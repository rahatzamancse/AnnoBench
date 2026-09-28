"""Tests for the OpenRouter adapter."""

import base64
import io

import pytest
from PIL import Image

from annobench.models.openrouter import OpenRouterModel


def _png_bytes(width: int = 8, height: int = 8) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(buf, format="PNG")
    return buf.getvalue()


def _jpeg_b64() -> str:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), "blue").save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode()


class TestOpenRouterInit:
    def test_requires_api_key(self, monkeypatch):
        monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
        with pytest.raises(ValueError, match="OPENROUTER_API_KEY"):
            OpenRouterModel({"model_name": "openai/gpt-4o"})

    def test_env_key_and_default_base_url(self, monkeypatch):
        monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-env")
        model = OpenRouterModel({"model_name": "openai/gpt-4o"})
        assert model.client.api_key == "sk-or-env"
        assert str(model.client.base_url).rstrip("/") == "https://openrouter.ai/api/v1"
        assert model.client.default_headers.get("X-OpenRouter-Title") == "AnnoBench"

    def test_raster_flag_requires_model(self):
        model = OpenRouterModel({
            "model_name": "openai/gpt-4o",
            "api_key": "sk-or-test",
            "supports_raster_generation": True,
        })
        assert model.supports_raster_generation is False
        enabled = OpenRouterModel({
            "model_name": "openai/gpt-4o",
            "api_key": "sk-or-test",
            "supports_raster_generation": True,
            "raster_generation_model": "google/gemini-2.5-flash-image",
        })
        assert enabled.supports_raster_generation is True


class TestOpenRouterText:
    def test_chat_completion_shape(self, mocker):
        model = OpenRouterModel({"model_name": "openai/gpt-4o", "api_key": "k"})
        response = mocker.Mock()
        response.choices = [mocker.Mock(message=mocker.Mock(content="hello"))]
        response.usage = mocker.Mock(prompt_tokens=2, completion_tokens=3, total_tokens=5)
        response.model_dump.return_value = {"id": "x"}
        create = mocker.patch.object(
            model.client.chat.completions, "create", return_value=response,
        )

        result = model.generate_text("Hi", system_prompt="Be brief", temperature=0.2, max_tokens=32)

        kwargs = create.call_args.kwargs
        assert kwargs["model"] == "openai/gpt-4o"
        assert kwargs["messages"][0] == {"role": "system", "content": "Be brief"}
        assert kwargs["messages"][1] == {"role": "user", "content": "Hi"}
        assert kwargs["max_tokens"] == 32
        assert result.text == "hello"
        assert result.usage.input_tokens == 2
        assert result.usage.output_tokens == 3
        assert result.usage.total_tokens == 5

    def test_vision_sends_data_url(self, mocker, tmp_path):
        image = tmp_path / "chart.png"
        image.write_bytes(_png_bytes())
        model = OpenRouterModel({
            "model_name": "openai/gpt-4o",
            "api_key": "k",
            "supports_vision": True,
        })
        response = mocker.Mock()
        response.choices = [mocker.Mock(message=mocker.Mock(content="seen"))]
        response.usage = None
        response.model_dump.return_value = {}
        create = mocker.patch.object(
            model.client.chat.completions, "create", return_value=response,
        )

        model.generate_text("Describe", raster_paths=[str(image)])

        content = create.call_args.kwargs["messages"][0]["content"]
        assert content[0] == {"type": "text", "text": "Describe"}
        assert content[1]["type"] == "image_url"
        assert content[1]["image_url"]["url"].startswith("data:image/png;base64,")

    def test_is_available(self, mocker):
        model = OpenRouterModel({"model_name": "openai/gpt-4o", "api_key": "k"})
        mocker.patch.object(model.client.models, "list", return_value=[])
        assert model.is_available() is True
        mocker.patch.object(model.client.models, "list", side_effect=RuntimeError("down"))
        assert model.is_available() is False


class TestOpenRouterCatalog:
    def test_list_models(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"data": [
                {
                    "id": "openai/gpt-4o",
                    "name": "GPT-4o",
                    "architecture": {"input_modalities": ["text", "image"]},
                    "pricing": {"prompt": "0.0000025", "completion": "0.00001"},
                },
                {
                    "id": "meta/llama",
                    "name": "Llama",
                    "architecture": {"input_modalities": ["text"]},
                    "pricing": {"prompt": "-1", "completion": "0"},
                },
            ]},
        )
        models = OpenRouterModel.list_models(None, None)
        gpt = next(item for item in models if item["value"] == "openai/gpt-4o")
        assert gpt["vision"] is True
        assert gpt["pricing"]["input_per_1m"] == pytest.approx(2.5)
        assert gpt["pricing"]["output_per_1m"] == pytest.approx(10)
        assert gpt["pricing"]["raster_input_tokens"] == 1000
        llama = next(item for item in models if item["value"] == "meta/llama")
        assert llama["vision"] is False
        assert "pricing" not in llama

    def test_list_raster_models(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"data": [
                {
                    "id": "google/gemini-2.5-flash-image",
                    "name": "Gemini Image",
                    "architecture": {"input_modalities": ["text", "image"]},
                },
                {
                    "id": "black-forest-labs/flux",
                    "name": "Flux",
                    "architecture": {"input_modalities": ["text"]},
                },
            ]},
        )
        models = OpenRouterModel.list_raster_models("sk-or", "https://openrouter.ai/api/v1")
        by_id = {item["value"]: item for item in models}
        assert by_id["google/gemini-2.5-flash-image"]["edits"] is True
        assert by_id["black-forest-labs/flux"]["edits"] is False


class TestOpenRouterRaster:
    def _model(self) -> OpenRouterModel:
        return OpenRouterModel({
            "model_name": "openai/gpt-4o",
            "api_key": "k",
            "supports_raster_generation": True,
            "raster_generation_model": "google/gemini-2.5-flash-image",
            "raster_generation_quality": "low",
        })

    def test_image_request_and_jpeg_normalized(self, mocker, tmp_path):
        source = tmp_path / "wide.png"
        source.write_bytes(_png_bytes(160, 90))
        model = self._model()
        post = mocker.patch.object(model.client, "post", return_value={
            "data": [{"b64_json": _jpeg_b64()}],
            "usage": {"prompt_tokens": 4, "completion_tokens": 8, "total_tokens": 12},
        })

        result = model.generate_raster("annotate", source_raster_path=str(source))

        body = post.call_args.kwargs["body"]
        assert body["model"] == "google/gemini-2.5-flash-image"
        assert body["quality"] == "low"
        assert body["aspect_ratio"] == "16:9"
        assert body["input_references"][0]["image_url"]["url"].startswith("data:image/png;base64,")
        assert result.raster_data.startswith(b"\x89PNG")
        assert result.usage.input_tokens == 4
        assert result.usage.output_tokens == 8

    def test_pricing_per_image_plus_reference(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"endpoints": [{"pricing": [
                {"billable": "output_image", "unit": "image", "cost_usd": 0.05},
                {"billable": "input_reference", "unit": "image", "cost_usd": 0.01},
            ]}]},
        )
        pricing = OpenRouterModel.raster_model_pricing("m", None, None)
        assert pricing is not None
        for quality in ("low", "medium", "high"):
            assert pricing[quality]["1024x1024"] == pytest.approx(0.06)
            assert pricing[quality]["1536x1024"] == pytest.approx(0.06)

    def test_pricing_megapixel_and_variant(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"endpoints": [{"pricing": [
                {"billable": "output_image", "unit": "megapixel", "cost_usd": 1.0, "variant": "4k"},
                {"billable": "output_image", "unit": "megapixel", "cost_usd": 1.0, "variant": "1k"},
            ]}]},
        )
        pricing = OpenRouterModel.raster_model_pricing("m", None, None)
        assert pricing["high"]["1024x1024"] == pytest.approx(1024 * 1024 / 1_000_000)
        assert pricing["high"]["1536x1024"] == pytest.approx(1536 * 1024 / 1_000_000)

    def test_pricing_cheapest_endpoint(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"endpoints": [
                {"pricing": [{"billable": "output_image", "unit": "image", "cost_usd": 0.20}]},
                {"pricing": [{"billable": "output_image", "unit": "image", "cost_usd": 0.04}]},
            ]},
        )
        pricing = OpenRouterModel.raster_model_pricing("m", None, None)
        assert pricing["low"]["1024x1024"] == pytest.approx(0.04)

    def test_pricing_token_unit_is_unknown(self, mocker):
        mocker.patch(
            "annobench.models.openrouter.gateway_get",
            return_value={"endpoints": [{"pricing": [
                {"billable": "output_image", "unit": "token", "cost_usd": 0.00001},
            ]}]},
        )
        assert OpenRouterModel.raster_model_pricing("m", None, None) is None
