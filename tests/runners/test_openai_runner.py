#! /usr/bin/env python3
"""
Tests for OpenAIRunner.
"""

import sys
from pathlib import Path
import tempfile
import pytest

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

# Import with real openai library
from chartbench.runners.adapters.openai import OpenAIRunner


class TestOpenAIRunnerInit:
    """Test suite for OpenAIRunner initialization."""
    
    def test_openai_init_basic(self):
        """Test basic OpenAI runner initialization."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-api-key",
            "type": "openai"
        }
        runner = OpenAIRunner(config)
        
        assert runner.model_name == "gpt-4o"
        assert runner.client.api_key == "test-api-key"
    
    def test_openai_init_with_env_var(self, mocker):
        """Test OpenAI runner initialization with environment variable."""
        mocker.patch.dict('os.environ', {'OPENAI_API_KEY': 'env-api-key'})
        
        config = {
            "model_name": "gpt-3.5-turbo"
        }
        runner = OpenAIRunner(config)
        
        assert runner.client.api_key == "env-api-key"
    
    def test_openai_init_no_api_key(self, mocker):
        """Test OpenAI runner initialization without API key."""
        mocker.patch.dict('os.environ', {}, clear=True)
        
        config = {
            "model_name": "gpt-4o"
        }
        
        with pytest.raises(ValueError, match="API key must be provided"):
            OpenAIRunner(config)
    
    def test_openai_init_custom_base_url(self):
        """Test OpenAI runner with custom base URL."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "base_url": "https://api.openai.com/v1"
        }
        runner = OpenAIRunner(config)
        
        # OpenAI client stores base_url as a URL object, convert to string for comparison
        assert str(runner.client.base_url).rstrip('/') == "https://api.openai.com/v1"
    
    def test_openai_init_with_organization(self):
        """Test OpenAI runner with organization."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "organization": "org-12345"
        }
        runner = OpenAIRunner(config)
        
        assert runner.client.organization == "org-12345"
    
    def test_openai_init_vision_model_detection(self):
        """Test automatic vision model detection."""
        vision_models = [
            "gpt-4o",
            "gpt-4-turbo",
            "gpt-4-vision-preview",
            "gpt-4o-mini"
        ]
        
        for model in vision_models:
            config = {
                "model_name": model,
                "api_key": "test-key"
            }
            runner = OpenAIRunner(config)
            assert runner.supports_vision is True, f"Failed for {model}"
    
    def test_openai_init_text_model(self):
        """Test text-only model initialization."""
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        assert runner.supports_vision is False
    
    def test_openai_init_explicit_vision_support(self):
        """Test explicit vision support configuration."""
        config = {
            "model_name": "custom-model",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        assert runner.supports_vision is True
    
    def test_openai_init_timeout(self):
        """Test timeout configuration."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "timeout": 120
        }
        runner = OpenAIRunner(config)
        
        assert runner.timeout == 120


class TestOpenAIRunnerAvailability:
    """Test suite for OpenAIRunner availability check."""
    
    def test_is_available_success(self, mocker):
        """Test is_available when OpenAI API is accessible."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        # Mock the list method to succeed
        mock_list = mocker.patch.object(runner.client.models, 'list', return_value=[])
        
        assert runner.is_available()
        mock_list.assert_called_once()
    
    def test_is_available_failure(self, mocker):
        """Test is_available when API is not accessible."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        # Mock the list method to raise an exception
        mocker.patch.object(runner.client.models, 'list', 
                           side_effect=Exception("API unavailable"))
        
        assert not runner.is_available()


class TestOpenAIRunnerTextGeneration:
    """Test suite for OpenAIRunner text-only generation."""
    
    def test_generate_text_only_success(self, mocker):
        """Test successful text-only generation."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        # Create a mock response using actual OpenAI types
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="This is a bar chart"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create', 
                           return_value=mock_response)
        
        result = runner.generate("What type of chart is this?")
        
        assert result["response"] == "This is a bar chart"
        assert "metadata" in result
        assert result["metadata"]["model"] == "gpt-3.5-turbo"
        assert "time_taken" in result["metadata"]
        assert result["metadata"]["had_image"] is False
    
    def test_generate_text_only_with_system_prompt(self, mocker):
        """Test text generation with system prompt."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test response"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        runner.generate(
            "What is this?",
            system_prompt="You are a helpful assistant"
        )
        
        # Verify system prompt was included
        call_args = mock_create.call_args
        messages = call_args[1]['messages']
        assert any(msg["role"] == "system" for msg in messages)
        assert any(msg["content"] == "You are a helpful assistant" 
                  for msg in messages if msg["role"] == "system")
    
    def test_generate_text_only_error(self, mocker):
        """Test text generation with API error."""
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           side_effect=Exception("API Error"))
        
        result = runner.generate("Test prompt")
        
        assert "Error" in result["response"]
        assert result["metadata"].get("error") is not None
    
    def test_generate_with_temperature(self, mocker):
        """Test generation with custom temperature."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key",
            "temperature": 0.7
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        runner.generate("Test")
        
        # Verify temperature was set
        call_args = mock_create.call_args
        assert call_args[1]['temperature'] == 0.7
    
    def test_generate_with_max_tokens(self, mocker):
        """Test generation with custom max tokens."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key",
            "max_tokens": 2048
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        runner.generate("Test")
        
        # Verify max_tokens was set
        call_args = mock_create.call_args
        assert call_args[1]['max_tokens'] == 2048


class TestOpenAIRunnerVisionGeneration:
    """Test suite for OpenAIRunner vision model generation."""
    
    def test_generate_with_image_success(self, mocker):
        """Test successful vision generation with image."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-4o",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="This is a bar chart showing sales data"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=100,
                completion_tokens=20,
                total_tokens=120
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        # Create a temporary image file
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            result = runner.generate("What is in this image?", image_path=tmp_path)
            
            assert result["response"] == "This is a bar chart showing sales data"
            assert result["metadata"]["had_image"] is True
            
            # Verify image was included in the request
            call_args = mock_create.call_args
            messages = call_args[1]['messages']
            user_message = next(msg for msg in messages if msg["role"] == "user")
            
            # For vision requests, content should be a list
            assert isinstance(user_message["content"], list)
        finally:
            Path(tmp_path).unlink()
    
    def test_generate_with_image_and_system_prompt(self, mocker):
        """Test vision generation with system prompt."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-4o",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=100,
                completion_tokens=20,
                total_tokens=120
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            runner.generate(
                "Describe this image",
                image_path=tmp_path,
                system_prompt="You are a chart expert"
            )
            
            # Verify system message was included
            call_args = mock_create.call_args
            messages = call_args[1]['messages']
            assert any(msg["role"] == "system" for msg in messages)
        finally:
            Path(tmp_path).unlink()
    
    def test_generate_with_invalid_image(self, mocker):
        """Test generation with invalid image path."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-4o",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=100,
                completion_tokens=20,
                total_tokens=120
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           return_value=mock_response)
        
        result = runner.generate(
            "Describe this",
            image_path="/nonexistent/image.png"
        )
        
        # Should still work but indicate image loading failed
        assert "response" in result
    
    def test_generate_vision_model_without_image(self, mocker):
        """Test vision model without image (text-only mode)."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-4o",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="4"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=1,
                total_tokens=11
            )
        )
        
        mock_create = mocker.patch.object(runner.client.chat.completions, 'create',
                                         return_value=mock_response)
        
        result = runner.generate("What is 2+2?")
        
        assert result["metadata"]["had_image"] is False
        
        # Verify text-only message format
        call_args = mock_create.call_args
        messages = call_args[1]['messages']
        user_message = next(msg for msg in messages if msg["role"] == "user")
        assert isinstance(user_message["content"], str)
    
    def test_generate_text_model_with_image(self, mocker):
        """Test text-only model ignores image."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key",
            "supports_vision": False
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           return_value=mock_response)
        
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            result = runner.generate("Test", image_path=tmp_path)
            
            # Should ignore image for text-only model
            assert result["metadata"]["had_image"] is False
        finally:
            Path(tmp_path).unlink()
    
    def test_build_vision_message_png(self):
        """Test building vision message with PNG image."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            message = runner._build_vision_message("Test prompt", tmp_path)
            
            assert message["role"] == "user"
            assert isinstance(message["content"], list)
            assert any(item["type"] == "image_url" for item in message["content"])
            
            # Check image format
            image_item = next(item for item in message["content"] 
                            if item["type"] == "image_url")
            assert "data:image/png" in image_item["image_url"]["url"]
        finally:
            Path(tmp_path).unlink()
    
    def test_build_vision_message_jpeg(self):
        """Test building vision message with JPEG image."""
        config = {
            "model_name": "gpt-4o",
            "api_key": "test-key",
            "supports_vision": True
        }
        runner = OpenAIRunner(config)
        
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp:
            tmp.write(b'\xff\xd8\xff')
            tmp_path = tmp.name
        
        try:
            message = runner._build_vision_message("Test prompt", tmp_path)
            
            # Check image format
            image_item = next(item for item in message["content"] 
                            if item["type"] == "image_url")
            assert "data:image/jpeg" in image_item["image_url"]["url"]
        finally:
            Path(tmp_path).unlink()


class TestOpenAIRunnerMetadata:
    """Test suite for OpenAIRunner metadata handling."""
    
    def test_metadata_includes_timing(self, mocker):
        """Test that metadata includes timing information."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           return_value=mock_response)
        
        result = runner.generate("Test")
        
        metadata = result["metadata"]
        assert "time_taken" in metadata
        assert metadata["model"] == "gpt-3.5-turbo"
    
    def test_metadata_includes_token_counts(self, mocker):
        """Test that metadata includes token counts."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=50,
                completion_tokens=100,
                total_tokens=150
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           return_value=mock_response)
        
        result = runner.generate("Test")
        
        metadata = result["metadata"]
        assert metadata["prompt_tokens"] == 50
        assert metadata["completion_tokens"] == 100
        assert metadata["total_tokens"] == 150
    
    def test_metadata_includes_finish_reason(self, mocker):
        """Test that metadata includes finish reason."""
        from openai.types.chat import ChatCompletion, ChatCompletionMessage
        from openai.types.chat.chat_completion import Choice
        from openai.types import CompletionUsage
        
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mock_response = ChatCompletion(
            id="chatcmpl-123",
            model="gpt-3.5-turbo",
            object="chat.completion",
            created=1234567890,
            choices=[
                Choice(
                    index=0,
                    message=ChatCompletionMessage(
                        role="assistant",
                        content="Test"
                    ),
                    finish_reason="stop"
                )
            ],
            usage=CompletionUsage(
                prompt_tokens=10,
                completion_tokens=5,
                total_tokens=15
            )
        )
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           return_value=mock_response)
        
        result = runner.generate("Test")
        
        metadata = result["metadata"]
        assert metadata["finish_reason"] == "stop"


class TestOpenAIRunnerErrorHandling:
    """Test suite for OpenAIRunner error handling."""
    
    def test_handle_api_error(self, mocker):
        """Test handling of API errors."""
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           side_effect=Exception("Rate limit exceeded"))
        
        result = runner.generate("Test")
        
        assert "Error" in result["response"]
        assert "error" in result["metadata"]
    
    def test_handle_timeout(self, mocker):
        """Test handling of timeout."""
        config = {
            "model_name": "gpt-3.5-turbo",
            "api_key": "test-key"
        }
        runner = OpenAIRunner(config)
        
        mocker.patch.object(runner.client.chat.completions, 'create',
                           side_effect=Exception("Timeout"))
        
        result = runner.generate("Test")
        
        assert "Error" in result["response"]
