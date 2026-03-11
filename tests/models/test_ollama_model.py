"""
Tests for OllamaModel.
"""

import time

import pytest

from annobench.models.base import BatchRequest
from annobench.models.ollama import OllamaModel


class TestOllamaModelInit:
    def test_basic_init(self):
        config = {"model_name": "llama3", "type": "ollama"}
        model = OllamaModel(config)

        assert model.name == "llama3"
        assert model._base_url == "http://localhost:11434"
        assert model._api_endpoint == "http://localhost:11434/api/generate"
        assert model._chat_endpoint == "http://localhost:11434/api/chat"

    def test_custom_url(self):
        config = {"model_name": "llama3", "base_url": "http://remote:11434"}
        model = OllamaModel(config)

        assert model._base_url == "http://remote:11434"
        assert model._api_endpoint == "http://remote:11434/api/generate"
        assert model._chat_endpoint == "http://remote:11434/api/chat"

    def test_vision_model_detection(self):
        for name in ["llama3.2-vision", "llava", "bakllava", "multimodal-model"]:
            model = OllamaModel({"model_name": name})
            assert model.supports_vision is True, f"Failed for {name}"

    def test_text_model_no_vision(self):
        model = OllamaModel({"model_name": "llama3"})
        assert model.supports_vision is False

    def test_explicit_vision_support(self):
        model = OllamaModel({"model_name": "custom", "supports_vision": True})
        assert model.supports_vision is True

    def test_no_image_generation(self):
        model = OllamaModel({"model_name": "llama3"})
        assert model.supports_image_generation is False

    def test_timeout_config(self):
        model = OllamaModel({"model_name": "llama3", "timeout": 60})
        assert model._timeout == 60


class TestOllamaModelAvailability:
    def test_is_available_success(self, mocker):
        mock_resp = mocker.Mock(status_code=200)
        mocker.patch("annobench.models.ollama.http_requests.get", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is True

    def test_is_available_failure(self, mocker):
        mocker.patch(
            "annobench.models.ollama.http_requests.get",
            side_effect=Exception("Connection refused"),
        )

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is False

    def test_is_available_error_status(self, mocker):
        mock_resp = mocker.Mock(status_code=500)
        mocker.patch("annobench.models.ollama.http_requests.get", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is False


class TestOllamaModelBatch:
    def test_submit_batch_returns_id(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {
            "response": "Test response",
            "prompt_eval_count": 10,
            "eval_count": 5,
        }
        mocker.patch("annobench.models.ollama.http_requests.post", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        requests = [BatchRequest(custom_id="t1", prompt="Hello")]
        batch_id = model.submit_batch(requests)

        assert batch_id is not None
        assert len(batch_id) > 0

    def test_batch_completes(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {
            "response": "Test response",
            "prompt_eval_count": 10,
            "eval_count": 5,
        }
        mocker.patch("annobench.models.ollama.http_requests.post", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        requests = [BatchRequest(custom_id="t1", prompt="Hello")]
        batch_id = model.submit_batch(requests)

        for _ in range(50):
            status = model.get_batch_status(batch_id)
            if status.status == "completed":
                break
            time.sleep(0.1)

        status = model.get_batch_status(batch_id)
        assert status.status == "completed"
        assert status.total == 1
        assert status.completed == 1

        results = model.get_batch_results(batch_id)
        assert len(results) == 1
        assert results[0].custom_id == "t1"
        assert results[0].response is not None
        assert results[0].response.text == "Test response"

    def test_batch_status_unknown_id(self):
        model = OllamaModel({"model_name": "llama3"})
        status = model.get_batch_status("nonexistent-id")
        assert status.status == "failed"

    def test_batch_results_unknown_id(self):
        model = OllamaModel({"model_name": "llama3"})
        results = model.get_batch_results("nonexistent-id")
        assert results == []

    def test_cancel_batch(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "Test"}
        mocker.patch("annobench.models.ollama.http_requests.post", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        requests = [
            BatchRequest(custom_id=f"t{i}", prompt=f"Task {i}")
            for i in range(10)
        ]
        batch_id = model.submit_batch(requests)
        model.cancel_batch(batch_id)

        status = model.get_batch_status(batch_id)
        assert status.status == "failed"

    def test_batch_handles_api_error(self, mocker):
        import requests as req_lib

        mocker.patch(
            "annobench.models.ollama.http_requests.post",
            side_effect=req_lib.exceptions.ConnectionError("Cannot connect"),
        )

        model = OllamaModel({"model_name": "llama3"})
        requests = [BatchRequest(custom_id="t1", prompt="Test")]
        batch_id = model.submit_batch(requests)

        for _ in range(50):
            status = model.get_batch_status(batch_id)
            if status.status == "completed":
                break
            time.sleep(0.1)

        status = model.get_batch_status(batch_id)
        assert status.status == "completed"
        assert status.failed == 1

        results = model.get_batch_results(batch_id)
        assert len(results) == 1
        assert results[0].error is not None
