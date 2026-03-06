"""
Tests for LLMRunner.
"""

import base64
import tempfile
from pathlib import Path

import pytest

from annobench.models.base import LLMModel, ModelResponse, TokenUsage, ImageResponse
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

    @property
    def name(self) -> str:
        return self._name

    @property
    def supports_vision(self) -> bool:
        return self._vision

    @property
    def supports_image_generation(self) -> bool:
        return self._image_gen

    def generate_text(self, prompt, /, **kwargs) -> ModelResponse:
        return ModelResponse(
            text="dummy response",
            usage=TokenUsage(input_tokens=5, output_tokens=3, total_tokens=8),
        )

    def generate_image(self, prompt, /, **kwargs) -> ImageResponse:
        return ImageResponse(
            image_data=b"\x89PNG\r\n\x1a\n",
            usage=TokenUsage(input_tokens=10, output_tokens=0, total_tokens=10),
        )

    def is_available(self) -> bool:
        return self._available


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


class TestLLMRunnerGenerate:
    def test_generate_text(self):
        runner = LLMRunner(DummyModel())
        result = runner.generate("Hello")

        assert result["response"] == "dummy response"
        assert result["metadata"]["full_prompt"].endswith("Task: Hello\n")
        assert result["metadata"]["input_tokens"] == 5
        assert result["metadata"]["output_tokens"] == 3
        assert result["metadata"]["total_tokens"] == 8

    def test_generate_routes_to_image(self):
        runner = LLMRunner(DummyModel(image_gen=True))
        result = runner.generate("Annotate this chart", output_format="raster")

        assert result["response"] == "[IMAGE_OUTPUT]"
        assert result["metadata"]["image_generation_used"] is True
        assert "output_image_path" in result["metadata"]
        Path(result["metadata"]["output_image_path"]).unlink()

    def test_generate_text_when_no_image_gen(self):
        runner = LLMRunner(DummyModel(image_gen=False))
        result = runner.generate("Annotate this chart", output_format="raster")

        assert result["response"] == "dummy response"


class TestLLMRunnerPromptFormatting:
    def test_text_output_instructions(self):
        prompt = LLMRunner.format_prompt_with_instructions("What is this?")
        assert "ANSWER:" in prompt
        assert "Task: What is this?" in prompt

    def test_code_output_instructions(self):
        prompt = LLMRunner.format_prompt_with_instructions(
            "Add annotation", output_format="vegalite",
        )
        assert "vegalite" in prompt.lower()
        assert "Task: Add annotation" in prompt

    def test_text_inputs_formatting(self):
        text_inputs = [{"type": "vegalite", "content": '{"$schema":"..."}'}]
        prompt = LLMRunner.format_prompt_with_instructions(
            "Modify", text_inputs=text_inputs, output_format="vegalite",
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


class TestLLMRunnerUtilities:
    def test_load_image(self):
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp.write(b"\x89PNG\r\n\x1a\n")
            tmp_path = tmp.name

        try:
            data = LLMRunner.load_image(tmp_path)
            assert data is not None
            assert len(data) > 0
        finally:
            Path(tmp_path).unlink()

    def test_load_image_nonexistent(self):
        assert LLMRunner.load_image("/nonexistent.png") is None

    def test_encode_image_base64(self):
        test_data = b"\x89PNG\r\n\x1a\n"
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp.write(test_data)
            tmp_path = tmp.name

        try:
            encoded = LLMRunner.encode_image_base64(tmp_path)
            assert encoded is not None
            assert base64.b64decode(encoded) == test_data
        finally:
            Path(tmp_path).unlink()

    def test_encode_image_base64_nonexistent(self):
        assert LLMRunner.encode_image_base64("/nonexistent.png") is None


class TestLLMRunnerFromConfig:
    def test_from_config_ollama(self):
        config = {"type": "ollama", "model_name": "llama3"}
        runner = LLMRunner.from_config(config)

        assert runner.model_name == "llama3"
        assert runner is not None

    def test_from_config_unknown(self):
        with pytest.raises(ValueError, match="Unknown model provider"):
            LLMRunner.from_config({"type": "nonexistent", "model_name": "x"})
