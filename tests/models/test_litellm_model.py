"""Tests for the LiteLLM Proxy adapter."""

import base64
import io

import requests
from PIL import Image

from annobench.models.litellm import LiteLLMModel


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), "green").save(buf, format="PNG")
    return buf.getvalue()


def _image_response(mocker, payload: bytes):
    item = mocker.Mock(b64_json=base64.b64encode(payload).decode(), url=None)
    response = mocker.Mock(data=[item], usage=mocker.Mock(
        input_tokens=1, output_tokens=2, total_tokens=3,
        prompt_tokens=1, completion_tokens=2,
    ))
    response.model_dump.return_value = {"data": []}
    return response


class TestLiteLLMInit:
    def test_optional_key_and_default_base(self, monkeypatch):
        monkeypatch.delenv("LITELLM_API_KEY", raising=False)
        monkeypatch.delenv("LITELLM_BASE_URL", raising=False)
        model = LiteLLMModel({"model_name": "local-model"})
        assert model.client.api_key == "sk-none"
        assert str(model.client.base_url).rstrip("/") == "http://localhost:4000/v1"

    def test_strips_v1_suffix(self):
        model = LiteLLMModel({
            "model_name": "local-model",
            "api_key": "sk-proxy",
            "base_url": "http://proxy.internal:4000/v1",
        })
        assert str(model.client.base_url).rstrip("/") == "http://proxy.internal:4000/v1"
        assert model.supports_vision is False


class TestLiteLLMText:
    def test_chat_completion(self, mocker):
        model = LiteLLMModel({"model_name": "llama", "api_key": "sk"})
        response = mocker.Mock()
        response.choices = [mocker.Mock(message=mocker.Mock(content="ok"))]
        response.usage = mocker.Mock(prompt_tokens=5, completion_tokens=6, total_tokens=11)
        response.model_dump.return_value = {}
        create = mocker.patch.object(
            model.client.chat.completions, "create", return_value=response,
        )
        result = model.generate_text("Hi")
        assert create.call_args.kwargs["model"] == "llama"
        assert result.usage.total_tokens == 11

    def test_is_available(self, mocker):
        model = LiteLLMModel({"model_name": "llama", "api_key": "sk"})
        mocker.patch.object(model.client.models, "list", side_effect=RuntimeError("down"))
        assert model.is_available() is False


class TestLiteLLMCatalog:
    def test_list_models_from_model_info(self, mocker):
        mocker.patch(
            "annobench.models.litellm.gateway_get",
            return_value={"data": [
                {
                    "model_name": "gpt-4o",
                    "model_info": {
                        "supports_vision": True,
                        "mode": "chat",
                        "input_cost_per_token": 0.0000025,
                        "output_cost_per_token": 0.00001,
                    },
                },
                {
                    "model_name": "flux",
                    "model_info": {"mode": "image_generation", "supports_vision": False},
                },
            ]},
        )
        models = LiteLLMModel.list_models("sk", "http://localhost:4000")
        assert [item["value"] for item in models] == ["gpt-4o"]
        assert models[0]["vision"] is True
        assert models[0]["pricing"]["input_per_1m"] == 2.5

    def test_list_models_falls_back(self, mocker):
        def get(url, api_key, timeout=30):
            if url.endswith("/model/info"):
                raise requests.RequestException("missing")
            return {"data": [{"id": "b-model"}, {"id": "a-model"}]}

        mocker.patch("annobench.models.litellm.gateway_get", side_effect=get)
        models = LiteLLMModel.list_models(None, None)
        assert [item["value"] for item in models] == ["a-model", "b-model"]
        assert models[0]["vision"] is False

    def test_list_raster_models(self, mocker):
        mocker.patch(
            "annobench.models.litellm.gateway_get",
            return_value={"data": [
                {"model_name": "chat", "model_info": {"mode": "chat"}},
                {"model_name": "draw", "model_info": {"mode": "image_generation"}},
                {
                    "model_name": "edit",
                    "model_info": {"mode": "image_generation", "supports_image_edit": True},
                },
                {"model_name": "paint", "model_info": {"mode": "image_edit"}},
            ]},
        )
        models = {item["value"]: item for item in LiteLLMModel.list_raster_models("sk", None)}
        assert "chat" not in models
        assert models["draw"]["edits"] is False
        assert models["edit"]["edits"] is True
        assert models["paint"]["edits"] is True


class TestLiteLLMRaster:
    def test_edit_when_source_present(self, mocker, tmp_path):
        source = tmp_path / "chart.png"
        source.write_bytes(_png_bytes())
        model = LiteLLMModel({
            "model_name": "chat",
            "api_key": "sk",
            "supports_raster_generation": True,
            "raster_generation_model": "gpt-image-1",
            "raster_generation_quality": "medium",
        })
        response = _image_response(mocker, _png_bytes())
        edit = mocker.patch.object(model.client.images, "edit", return_value=response)
        generate = mocker.patch.object(model.client.images, "generate")

        result = model.generate_raster("annotate", source_raster_path=str(source))

        assert edit.called
        assert generate.called is False
        assert edit.call_args.kwargs["quality"] == "medium"
        assert edit.call_args.kwargs["response_format"] == "b64_json"
        assert result.raster_data.startswith(b"\x89PNG")
        assert result.usage.total_tokens == 3

    def test_generate_without_source(self, mocker):
        model = LiteLLMModel({
            "model_name": "chat",
            "api_key": "sk",
            "raster_generation_model": "dall-e-3",
            "supports_raster_generation": True,
        })
        generate = mocker.patch.object(
            model.client.images, "generate", return_value=_image_response(mocker, _png_bytes()),
        )
        model.generate_raster("a new chart")
        assert generate.call_args.kwargs["model"] == "dall-e-3"
        assert generate.call_args.kwargs["size"] == "1024x1024"

    def test_fetches_url_when_b64_missing(self, mocker):
        model = LiteLLMModel({
            "model_name": "chat",
            "api_key": "sk",
            "raster_generation_model": "dall-e-3",
            "supports_raster_generation": True,
        })
        item = mocker.Mock(b64_json=None, url="http://images.test/out.png")
        response = mocker.Mock(data=[item], usage=None)
        response.model_dump.return_value = {}
        mocker.patch.object(model.client.images, "generate", return_value=response)
        fetched = mocker.Mock(content=_png_bytes())
        fetched.raise_for_status = mocker.Mock()
        mocker.patch("annobench.models.litellm.requests.get", return_value=fetched)

        result = model.generate_raster("draw")

        assert result.raster_data.startswith(b"\x89PNG")
        assert model.raster_model_pricing("dall-e-3", None, None) is None
