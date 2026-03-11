"""
Tests for LLMRunner.
"""

import pytest

from annobench.models.base import (
    BatchRequest,
    BatchResultItem,
    BatchStatus,
    LLMModel,
    ModelResponse,
    TokenUsage,
)
from annobench.runners.llm_runner import LLMRunner


class DummyModel(LLMModel):
    """Minimal LLMModel implementation for testing."""

    def __init__(
        self, *,
        name: str = "dummy",
        vision: bool = False,
        image_gen: bool = False,
        available: bool = True,
    ) -> None:
        self._name = name
        self._vision = vision
        self._image_gen = image_gen
        self._available = available
        self._submitted: list[list[BatchRequest]] = []
        self._batch_counter = 0

    @property
    def name(self) -> str:
        return self._name

    @property
    def supports_vision(self) -> bool:
        return self._vision

    @property
    def supports_image_generation(self) -> bool:
        return self._image_gen

    def is_available(self) -> bool:
        return self._available

    def submit_batch(self, requests: list[BatchRequest]) -> str:
        self._submitted.append(requests)
        self._batch_counter += 1
        return f"batch-{self._batch_counter}"

    def get_batch_status(self, batch_id: str) -> BatchStatus:
        return BatchStatus(batch_id=batch_id, status="completed", total=1, completed=1)

    def get_batch_results(self, batch_id: str) -> list[BatchResultItem]:
        return [
            BatchResultItem(
                custom_id="test-1",
                response=ModelResponse(
                    text="dummy response",
                    usage=TokenUsage(input_tokens=5, output_tokens=3, total_tokens=8),
                ),
            )
        ]

    def cancel_batch(self, batch_id: str) -> None:
        pass


class TestLLMRunnerInit:
    def test_basic_init(self):
        model = DummyModel()
        runner = LLMRunner(model)

        assert runner.model_name == "dummy"
        assert runner.model is model

    def test_init_with_config(self):
        model = DummyModel()
        config = {
            "model_type": "vision",
            "supports_thinking": True,
            "temperature": 0.7,
            "max_tokens": 2048,
        }
        runner = LLMRunner(model, config=config)

        assert runner.model_type == "vision"
        assert runner.supports_thinking is True
        assert runner.temperature == 0.7
        assert runner.max_tokens == 2048

    def test_init_defaults(self):
        model = DummyModel()
        runner = LLMRunner(model)

        assert runner.model_type == "text"
        assert runner.supports_thinking is False
        assert runner.temperature == 0.1
        assert runner.max_tokens == 1024


class TestLLMRunnerDelegation:
    def test_supports_vision_delegates(self):
        runner = LLMRunner(DummyModel(vision=True))
        assert runner.supports_vision is True

        runner2 = LLMRunner(DummyModel(vision=False))
        assert runner2.supports_vision is False

    def test_supports_image_generation_delegates(self):
        runner = LLMRunner(DummyModel(image_gen=True))
        assert runner.supports_image_generation is True

    def test_is_available_delegates(self):
        assert LLMRunner(DummyModel(available=True)).is_available() is True
        assert LLMRunner(DummyModel(available=False)).is_available() is False


class TestLLMRunnerBatch:
    def test_build_batch_request(self):
        runner = LLMRunner(DummyModel())
        req = runner.build_batch_request("task-1", "Hello")

        assert req.custom_id == "task-1"
        assert "Task: Hello" in req.prompt
        assert req.temperature == 0.1
        assert req.max_tokens == 1024

    def test_build_batch_request_with_output_type(self):
        runner = LLMRunner(DummyModel())
        req = runner.build_batch_request(
            "task-1", "Annotate", output_type="vegalite",
        )

        assert "vegalite" in req.prompt.lower() or "Vega-Lite" in req.prompt

    def test_build_batch_request_with_chart_description(self):
        runner = LLMRunner(DummyModel())
        req = runner.build_batch_request(
            "task-1", "Annotate", chart_description="A bar chart of sales",
        )

        assert "A bar chart of sales" in req.prompt

    def test_submit_batch_delegates(self):
        model = DummyModel()
        runner = LLMRunner(model)
        req = BatchRequest(custom_id="t1", prompt="Hello")
        batch_id = runner.submit_batch([req])

        assert batch_id == "batch-1"
        assert len(model._submitted) == 1
        assert model._submitted[0][0].custom_id == "t1"

    def test_get_batch_status_delegates(self):
        runner = LLMRunner(DummyModel())
        status = runner.get_batch_status("batch-1")

        assert status.status == "completed"
        assert status.total == 1

    def test_get_batch_results_delegates(self):
        runner = LLMRunner(DummyModel())
        results = runner.get_batch_results("batch-1")

        assert len(results) == 1
        assert results[0].custom_id == "test-1"
        assert results[0].response is not None
        assert results[0].response.text == "dummy response"

    def test_cancel_batch_delegates(self):
        runner = LLMRunner(DummyModel())
        runner.cancel_batch("batch-1")


class TestLLMRunnerPromptFormatting:
    def test_text_output_instructions(self):
        prompt = LLMRunner.format_prompt_with_instructions("What is this?")
        assert "ANSWER:" in prompt
        assert "Task: What is this?" in prompt

    def test_code_output_instructions(self):
        prompt = LLMRunner.format_prompt_with_instructions(
            "Add annotation", output_type="vegalite",
        )
        assert "vegalite" in prompt.lower()
        assert "Task: Add annotation" in prompt

    def test_text_inputs_formatting(self):
        text_inputs = [{"type": "vegalite", "content": '{"$schema":"..."}'}]
        prompt = LLMRunner.format_prompt_with_instructions(
            "Modify", text_inputs=text_inputs, output_type="vegalite",
        )
        assert "Vega-Lite Specification" in prompt
        assert '{"$schema":"..."}' in prompt

    def test_chart_description(self):
        prompt = LLMRunner.format_prompt_with_instructions(
            "Annotate", chart_description="A bar chart of sales",
        )
        assert "Chart Description: A bar chart of sales" in prompt


class TestLLMRunnerModelInfo:
    def test_get_model_info(self):
        model = DummyModel(vision=True)
        config = {
            "model_name": "dummy",
            "model_type": "vision",
            "supports_vision": True,
            "api_key": "secret-key",
            "temperature": 0.5,
        }
        runner = LLMRunner(model, config=config)
        info = runner.get_model_info()

        assert info["model_name"] == "dummy"
        assert info["model_type"] == "vision"
        assert info["supports_vision"] is True
        assert "api_key" not in info["config"]
        assert info["config"]["temperature"] == 0.5


class TestLLMRunnerFromConfig:
    def test_from_config_ollama(self):
        config = {"type": "ollama", "model_name": "llama3"}
        runner = LLMRunner.from_config(config)

        assert runner.model_name == "llama3"
        assert runner is not None

    def test_from_config_unknown(self):
        with pytest.raises(ValueError, match="Unknown model provider"):
            LLMRunner.from_config({"type": "nonexistent", "model_name": "x"})
