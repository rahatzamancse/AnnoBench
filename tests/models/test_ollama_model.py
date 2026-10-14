"""
Tests for OllamaModel.
"""

import tempfile
from pathlib import Path

import pytest
from PIL import Image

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

    def test_no_raster_generation(self):
        model = OllamaModel({"model_name": "llama3"})
        assert model.supports_raster_generation is False

    def test_timeout_config(self):
        model = OllamaModel({"model_name": "llama3", "timeout": 60})
        assert model._timeout == 60


class TestOllamaModelAvailability:
    def test_is_available_success(self, mocker):
        mock_resp = mocker.Mock(status_code=200)
        mocker.patch("annobench.models.ollama.requests.get", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is True

    def test_is_available_failure(self, mocker):
        mocker.patch(
            "annobench.models.ollama.requests.get",
            side_effect=Exception("Connection refused"),
        )

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is False

    def test_is_available_error_status(self, mocker):
        mock_resp = mocker.Mock(status_code=500)
        mocker.patch("annobench.models.ollama.requests.get", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        assert model.is_available() is False


class TestOllamaModelTextGeneration:
    def test_generate_text_success(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {
            "response": "This is a bar chart",
            "prompt_eval_count": 10,
            "eval_count": 20,
        }
        mocker.patch("annobench.models.ollama.requests.post", return_value=mock_resp)

        model = OllamaModel({"model_name": "llama3"})
        result = model.generate_text("What type of chart is this?")

        assert result.text == "This is a bar chart"
        assert result.usage is not None
        assert result.usage.input_tokens == 10
        assert result.usage.output_tokens == 20

    def test_generate_text_with_system_prompt(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "Test"}
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llama3"})
        model.generate_text("Hello", system_prompt="You are helpful")

        payload = mock_post.call_args.kwargs["json"]
        assert payload["system"] == "You are helpful"

    def test_generate_text_with_temperature(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "Test"}
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llama3"})
        model.generate_text("Test", temperature=0.7)

        payload = mock_post.call_args.kwargs["json"]
        assert payload["options"]["temperature"] == 0.7

    def test_generate_text_with_max_tokens(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "Test"}
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llama3"})
        model.generate_text("Test", max_tokens=2048)

        payload = mock_post.call_args.kwargs["json"]
        assert payload["options"]["num_predict"] == 2048

    def test_generate_text_api_error(self, mocker):
        import requests as req_lib

        mocker.patch(
            "annobench.models.ollama.requests.post",
            side_effect=req_lib.exceptions.ConnectionError("Cannot connect"),
        )

        model = OllamaModel({"model_name": "llama3"})
        with pytest.raises(req_lib.exceptions.ConnectionError):
            model.generate_text("Test")


class TestOllamaModelVisionGeneration:
    def test_generate_text_with_raster(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {
            "message": {"content": "This is a bar chart"},
            "prompt_eval_count": 100,
            "eval_count": 20,
        }
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llava", "supports_vision": True})

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            Image.new("RGB", (2, 2), "white").save(tmp, format="PNG")
            tmp_path = tmp.name

        try:
            result = model.generate_text("Describe this", raster_paths=[tmp_path])

            assert result.text == "This is a bar chart"
            call_url = mock_post.call_args.args[0]
            assert call_url.endswith("/api/chat")
        finally:
            Path(tmp_path).unlink()

    def test_generate_text_invalid_raster_path(self):
        model = OllamaModel({"model_name": "llava", "supports_vision": True})
        with pytest.raises(FileNotFoundError):
            model.generate_text("Describe", raster_paths=["/nonexistent.png"])

    def test_text_model_ignores_rasters(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "Text only"}
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llama3", "supports_vision": False})

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            Image.new("RGB", (2, 2), "white").save(tmp, format="PNG")
            tmp_path = tmp.name

        try:
            result = model.generate_text("Test", raster_paths=[tmp_path])

            assert result.text == "Text only"
            call_url = mock_post.call_args.args[0]
            assert call_url.endswith("/api/generate")
        finally:
            Path(tmp_path).unlink()

    def test_vision_model_without_rasters_uses_generate(self, mocker):
        mock_resp = mocker.Mock()
        mock_resp.raise_for_status = mocker.Mock()
        mock_resp.json.return_value = {"response": "4"}
        mock_post = mocker.patch(
            "annobench.models.ollama.requests.post", return_value=mock_resp,
        )

        model = OllamaModel({"model_name": "llava", "supports_vision": True})
        model.generate_text("What is 2+2?")

        call_url = mock_post.call_args.args[0]
        assert call_url.endswith("/api/generate")


class TestOllamaModelRasterGeneration:
    def test_generate_raster_not_supported(self):
        model = OllamaModel({"model_name": "llama3"})
        with pytest.raises(NotImplementedError):
            model.generate_raster("Generate a chart")
