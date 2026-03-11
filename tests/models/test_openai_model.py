"""
Tests for OpenAIModel.
"""

import io
import json
import tempfile
from pathlib import Path

import pytest

from annobench.models.base import BatchRequest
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


class TestOpenAIModelBatch:
    def test_submit_batch(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_file = mocker.Mock()
        mock_file.id = "file-abc123"
        mocker.patch.object(model.client.files, "create", return_value=mock_file)

        mock_batch = mocker.Mock()
        mock_batch.id = "batch-xyz789"
        mocker.patch.object(model.client.batches, "create", return_value=mock_batch)

        requests = [
            BatchRequest(custom_id="req-1", prompt="Hello world"),
            BatchRequest(custom_id="req-2", prompt="Test prompt"),
        ]
        batch_id = model.submit_batch(requests)

        assert batch_id == "batch-xyz789"
        model.client.files.create.assert_called_once()
        model.client.batches.create.assert_called_once()

    def test_get_batch_status(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_batch = mocker.Mock()
        mock_batch.status = "completed"
        mock_batch.request_counts = mocker.Mock(total=5, completed=5, failed=0)
        mocker.patch.object(model.client.batches, "retrieve", return_value=mock_batch)

        status = model.get_batch_status("batch-xyz789")

        assert status.status == "completed"
        assert status.total == 5
        assert status.completed == 5
        assert status.failed == 0

    def test_get_batch_status_in_progress(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_batch = mocker.Mock()
        mock_batch.status = "in_progress"
        mock_batch.request_counts = mocker.Mock(total=10, completed=3, failed=1)
        mocker.patch.object(model.client.batches, "retrieve", return_value=mock_batch)

        status = model.get_batch_status("batch-xyz789")

        assert status.status == "processing"
        assert status.total == 10
        assert status.completed == 3
        assert status.failed == 1

    def test_get_batch_results_empty(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mock_batch = mocker.Mock()
        mock_batch.output_file_id = None
        mocker.patch.object(model.client.batches, "retrieve", return_value=mock_batch)

        results = model.get_batch_results("batch-xyz789")
        assert results == []

    def test_get_batch_results_with_output(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        result_line = json.dumps({
            "custom_id": "req-1",
            "response": {
                "body": {
                    "output_text": "Test response",
                    "output": [
                        {
                            "type": "message",
                            "content": [{"type": "output_text", "text": "Test response"}],
                        }
                    ],
                    "usage": {"input_tokens": 10, "output_tokens": 5, "total_tokens": 15},
                },
            },
        })

        mock_batch = mocker.Mock()
        mock_batch.output_file_id = "file-out-123"
        mocker.patch.object(model.client.batches, "retrieve", return_value=mock_batch)

        mock_content = mocker.Mock()
        mock_content.text = result_line
        mocker.patch.object(model.client.files, "content", return_value=mock_content)

        results = model.get_batch_results("batch-xyz789")

        assert len(results) == 1
        assert results[0].custom_id == "req-1"
        assert results[0].response is not None
        assert results[0].response.text == "Test response"
        assert results[0].response.usage.input_tokens == 10

    def test_get_batch_results_with_error(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        result_line = json.dumps({
            "custom_id": "req-1",
            "error": {"message": "Rate limit exceeded"},
        })

        mock_batch = mocker.Mock()
        mock_batch.output_file_id = "file-out-123"
        mocker.patch.object(model.client.batches, "retrieve", return_value=mock_batch)

        mock_content = mocker.Mock()
        mock_content.text = result_line
        mocker.patch.object(model.client.files, "content", return_value=mock_content)

        results = model.get_batch_results("batch-xyz789")

        assert len(results) == 1
        assert results[0].custom_id == "req-1"
        assert results[0].error == "Rate limit exceeded"

    def test_cancel_batch(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mocker.patch.object(model.client.batches, "cancel")
        model.cancel_batch("batch-xyz789")
        model.client.batches.cancel.assert_called_once_with("batch-xyz789")


class TestOpenAIModelImageGeneration:
    def test_supports_image_generation_property(self):
        model = OpenAIModel({"model_name": "gpt-4o", "api_key": "k"})
        assert model.supports_image_generation is True


class TestOpenAIModelErrorHandling:
    def test_submit_batch_api_error(self, mocker):
        config = {"model_name": "gpt-4o", "api_key": "test-key"}
        model = OpenAIModel(config)

        mocker.patch.object(
            model.client.files, "create",
            side_effect=Exception("Rate limit exceeded"),
        )

        with pytest.raises(Exception, match="Rate limit"):
            model.submit_batch([BatchRequest(custom_id="t1", prompt="Test")])
