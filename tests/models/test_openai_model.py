"""
Tests for OpenAIModel.
"""

import tempfile
from pathlib import Path

import pytest
from PIL import Image

from annobench.models.openai import OpenAIModel


class TestOpenAIModelInit:
    def test_basic_init(self):
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-api-key",
            "type": "openai",
        }
        model = OpenAIModel(config)

        assert model.name == "gpt-4o"
        assert model.client.api_key == "test-api-key"

    def test_init_with_env_var(self, mocker):
        mocker.patch.dict("os.environ", {"OPENAI_API_KEY": "env-api-key"})
        config = {"model_name": "gpt-3.5-turbo"}
        model = OpenAIModel(config)

        assert model.client.api_key == "env-api-key"

    def test_init_no_api_key(self, mocker):
        mocker.patch.dict("os.environ", {}, clear=True)
        with pytest.raises(ValueError, match="API key must be provided"):
            OpenAIModel({"model_name": "gpt-4o"})

    def test_init_custom_base_url(self):
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "base_url": "https://api.openai.com/v1",
        }
        model = OpenAIModel(config)
        assert str(model.client.base_url).rstrip("/") == "https://api.openai.com/v1"

    def test_init_with_organization(self):
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "organization": "org-12345",
        }
        model = OpenAIModel(config)
        assert model.client.organization == "org-12345"

    def test_vision_model_detection(self):
        for model_name in ["gpt-4o", "gpt-4-turbo", "gpt-4-vision-preview", "gpt-4o-mini"]:
            model = OpenAIModel({"model_name": model_name, "api_key": "k"})
            assert model.supports_vision is True, f"Failed for {model_name}"

    def test_text_model_no_vision(self):
        model = OpenAIModel({"model_name": "gpt-3.5-turbo", "api_key": "k"})
        assert model.supports_vision is False

    def test_explicit_vision_support(self):
        config = {"model_name": "custom-model", "api_key": "k", "supports_vision": True}
        model = OpenAIModel(config)
        assert model.supports_vision is True

    def test_timeout_config(self):
        config = {"model_name": "gpt-4o", "api_key": "k", "timeout": 120}
        model = OpenAIModel(config)
        assert model._timeout == 120


class TestOpenAIModelAvailability:
    def test_is_available_success(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)
        mocker.patch.object(model.client.models, "list", return_value=[])
        assert model.is_available() is True

    def test_is_available_failure(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)
        mocker.patch.object(
            model.client.models, "list", side_effect=Exception("API unavailable"),
        )
        assert model.is_available() is False


class TestOpenAIModelTextGeneration:
    def _make_mock_response(self, mocker, text: str = "Test response"):
        resp = mocker.Mock()
        resp.output_text = text
        resp.usage = mocker.Mock(input_tokens=10, output_tokens=5, total_tokens=15)
        resp.status = "completed"
        resp.model_dump.return_value = {"id": "resp-123"}
        return resp

    def test_generate_text_success(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_resp = self._make_mock_response(mocker)
        mocker.patch.object(model.client.responses, "create", return_value=mock_resp)

        result = model.generate_text("Hello world")

        assert result.text == "Test response"
        assert result.usage is not None
        assert result.usage.input_tokens == 10
        assert result.usage.total_tokens == 15

    def test_generate_text_with_system_prompt(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_resp = self._make_mock_response(mocker)
        mock_create = mocker.patch.object(
            model.client.responses, "create", return_value=mock_resp,
        )

        model.generate_text(
            "Hello", system_prompt="You are a chart expert",
        )

        call_kwargs = mock_create.call_args[1]
        assert call_kwargs["instructions"] == "You are a chart expert"

    def test_generate_text_with_temperature(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_resp = self._make_mock_response(mocker)
        mock_create = mocker.patch.object(
            model.client.responses, "create", return_value=mock_resp,
        )

        model.generate_text("Test", temperature=0.7)

        call_kwargs = mock_create.call_args[1]
        assert call_kwargs["temperature"] == 0.7

    def test_generate_text_with_raster(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key", "supports_vision": True}
        model = OpenAIModel(config)

        mock_resp = self._make_mock_response(mocker, "This is a bar chart")
        mock_create = mocker.patch.object(
            model.client.responses, "create", return_value=mock_resp,
        )

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            Image.new("RGB", (2, 2), "white").save(tmp, format="PNG")
            tmp_path = tmp.name

        try:
            result = model.generate_text("Describe this", raster_paths=[tmp_path])
            assert result.text == "This is a bar chart"

            call_kwargs = mock_create.call_args[1]
            input_content = call_kwargs["input"]
            assert isinstance(input_content, list)
            assert input_content[0]["role"] == "user"
        finally:
            Path(tmp_path).unlink()

    def test_generate_text_ignores_raster_when_no_vision(self, mocker):
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key",
            "supports_vision": False,
        }
        model = OpenAIModel(config)

        mock_resp = self._make_mock_response(mocker)
        mock_create = mocker.patch.object(
            model.client.responses, "create", return_value=mock_resp,
        )

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            Image.new("RGB", (2, 2), "white").save(tmp, format="PNG")
            tmp_path = tmp.name

        try:
            model.generate_text("Test", raster_paths=[tmp_path])
            call_kwargs = mock_create.call_args[1]
            assert isinstance(call_kwargs["input"], str)
        finally:
            Path(tmp_path).unlink()


class TestOpenAIModelRasterGeneration:
    def test_supports_raster_generation_property(self):
        model = OpenAIModel({"model_name": "gpt-4o", "api_key": "k"})
        assert model.supports_raster_generation is True

    def test_generate_raster_success(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        import base64
        fake_raster_b64 = base64.b64encode(b"\x89PNG\r\n\x1a\n").decode()

        mock_output = mocker.Mock()
        mock_output.type = "image_generation_call"
        mock_output.result = fake_raster_b64

        mock_resp = mocker.Mock()
        mock_resp.output = [mock_output]
        mock_resp.usage = mocker.Mock(input_tokens=10, output_tokens=0, total_tokens=10)

        mocker.patch.object(model.client.responses, "create", return_value=mock_resp)

        result = model.generate_raster("Generate a chart")

        assert result.raster_data == b"\x89PNG\r\n\x1a\n"
        assert result.usage is not None
        assert result.usage.input_tokens == 10


class TestOpenAIModelErrorHandling:
    def test_generate_text_api_error(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mocker.patch.object(
            model.client.responses, "create",
            side_effect=Exception("Rate limit exceeded"),
        )

        with pytest.raises(Exception, match="Rate limit"):
            model.generate_text("Test")
