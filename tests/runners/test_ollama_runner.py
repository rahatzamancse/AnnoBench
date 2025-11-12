#! /usr/bin/env python3
"""
tests for OllamaRunner.
"""

import sys
from pathlib import Path
import tempfile

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.runners.adapters.ollama import OllamaRunner


class TestOllamaRunnerInit:
    """Test suite for OllamaRunner initialization."""
    
    def test_ollama_init_basic(self):
        """Test basic Ollama runner initialization."""
        config = {
            "model_name": "llama3",
            "type": "ollama"
        }
        runner = OllamaRunner(config)
        
        assert runner.model_name == "llama3"
        assert runner.base_url == "http://localhost:11434"
        assert runner.api_endpoint == "http://localhost:11434/api/generate"
        assert runner.chat_endpoint == "http://localhost:11434/api/chat"
    
    def test_ollama_init_custom_url(self):
        """Test Ollama runner with custom URL."""
        config = {
            "model_name": "llama3",
            "base_url": "http://remote-server:11434"
        }
        runner = OllamaRunner(config)
        
        assert runner.base_url == "http://remote-server:11434"
        assert runner.api_endpoint == "http://remote-server:11434/api/generate"
        assert runner.chat_endpoint == "http://remote-server:11434/api/chat"
    
    def test_ollama_init_vision_model_detection(self):
        """Test automatic vision model detection."""
        vision_models = [
            "llama3.2-vision",
            "llava",
            "bakllava",
            "multimodal-model"
        ]
        
        for model in vision_models:
            config = {"model_name": model}
            runner = OllamaRunner(config)
            assert runner.supports_vision == True, f"Failed for {model}"
    
    def test_ollama_init_text_model(self):
        """Test text-only model initialization."""
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        assert runner.supports_vision == False
    
    def test_ollama_init_explicit_vision_support(self):
        """Test explicit vision support configuration."""
        config = {
            "model_name": "custom-model",
            "supports_vision": True
        }
        runner = OllamaRunner(config)
        
        assert runner.supports_vision == True
    
    def test_ollama_init_timeout(self):
        """Test timeout configuration."""
        config = {
            "model_name": "llama3",
            "timeout": 60
        }
        runner = OllamaRunner(config)
        
        assert runner.timeout == 60


class TestOllamaRunnerAvailability:
    """Test suite for OllamaRunner availability check."""
    
    def test_is_available_success(self, mocker):
        """Test is_available when Ollama is running."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_get = mocker.patch('requests.get', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        assert runner.is_available() == True
        mock_get.assert_called_once_with(
            "http://localhost:11434/api/tags",
            timeout=5
        )
    
    def test_is_available_failure(self, mocker):
        """Test is_available when Ollama is not running."""
        mocker.patch('requests.get', side_effect=Exception("Connection refused"))
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        assert runner.is_available() == False
    
    def test_is_available_error_status(self, mocker):
        """Test is_available with error status code."""
        mock_response = mocker.Mock()
        mock_response.status_code = 500
        mocker.patch('requests.get', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        assert runner.is_available() == False


class TestOllamaRunnerTextGeneration:
    """Test suite for OllamaRunner text-only generation."""
    
    def test_generate_text_only_success(self, mocker):
        """Test successful text-only generation."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "response": "This is a bar chart",
            "total_duration": 1000000000,
            "load_duration": 100000000,
            "prompt_eval_count": 10,
            "eval_count": 20
        }
        mocker.patch('requests.post', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("What type of chart is this?")
        
        assert result["response"] == "This is a bar chart"
        assert "metadata" in result
        assert result["metadata"]["model"] == "llama3"
        assert "time_taken" in result["metadata"]
    
    def test_generate_text_only_with_system_prompt(self, mocker):
        """Test text generation with system prompt."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "response": "Test response"
        }
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        runner.generate(
            "What is this?",
            system_prompt="You are a helpful assistant"
        )
        
        # Verify system prompt was included
        call_args = mock_post.call_args
        payload = call_args[1]['json']
        assert payload["system"] == "You are a helpful assistant"
    
    def test_generate_text_only_error(self, mocker):
        """Test text generation with API error."""
        import requests
        mocker.patch('chartbench.runners.adapters.ollama.requests.post', 
                     side_effect=requests.exceptions.RequestException("Connection error"))
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test prompt")
        
        assert "Error" in result["response"]
        assert "error" in result["raw_response"]
    
    def test_generate_with_temperature(self, mocker):
        """Test generation with custom temperature."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"response": "Test"}
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llama3",
            "temperature": 0.7
        }
        runner = OllamaRunner(config)
        
        runner.generate("Test")
        
        # Verify temperature was set
        call_args = mock_post.call_args
        payload = call_args[1]['json']
        assert payload["options"]["temperature"] == 0.7
    
    def test_generate_with_max_tokens(self, mocker):
        """Test generation with custom max tokens."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"response": "Test"}
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llama3",
            "max_tokens": 2048
        }
        runner = OllamaRunner(config)
        
        runner.generate("Test")
        
        # Verify max_tokens was set
        call_args = mock_post.call_args
        payload = call_args[1]['json']
        assert payload["options"]["num_predict"] == 2048


class TestOllamaRunnerVisionGeneration:
    """Test suite for OllamaRunner vision model generation."""
    
    def test_generate_with_image_success(self, mocker):
        """Test successful vision generation with image."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "message": {
                "content": "This is a bar chart showing sales data"
            },
            "total_duration": 2000000000
        }
        mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llama3.2-vision",
            "supports_vision": True
        }
        runner = OllamaRunner(config)
        
        # Create a temporary image file
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            result = runner.generate("What is in this image?", image_path=tmp_path)
            
            assert result["response"] == "This is a bar chart showing sales data"
            assert result["metadata"]["had_image"] == True
        finally:
            Path(tmp_path).unlink()
    
    def test_generate_with_image_and_system_prompt(self, mocker):
        """Test vision generation with system prompt."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "message": {"content": "Test"}
        }
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llava",
            "supports_vision": True
        }
        runner = OllamaRunner(config)
        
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
            call_args = mock_post.call_args
            payload = call_args[1]['json']
            assert any(msg["role"] == "system" for msg in payload["messages"])
        finally:
            Path(tmp_path).unlink()
    
    def test_generate_with_invalid_image(self):
        """Test generation with invalid image path."""
        config = {
            "model_name": "llama3.2-vision",
            "supports_vision": True
        }
        runner = OllamaRunner(config)
        
        result = runner.generate(
            "Describe this",
            image_path="/nonexistent/image.png"
        )
        
        assert "Error" in result["response"]
        assert "error" in result["raw_response"]
    
    def test_generate_vision_model_without_image(self, mocker):
        """Test vision model without image (text-only mode)."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"response": "Text response"}
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llama3.2-vision",
            "supports_vision": True
        }
        runner = OllamaRunner(config)
        
        result = runner.generate("What is 2+2?")
        
        # Should use text-only endpoint
        assert mock_post.call_args[0][0].endswith("/api/generate")
        assert result["metadata"]["had_image"] == False
    
    def test_generate_text_model_with_image(self, mocker):
        """Test text-only model ignores image."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"response": "Text response"}
        mock_post = mocker.patch('requests.post', return_value=mock_response)
        
        config = {
            "model_name": "llama3",
            "supports_vision": False
        }
        runner = OllamaRunner(config)
        
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')
            tmp_path = tmp.name
        
        try:
            result = runner.generate("Test", image_path=tmp_path)
            
            # Should use text-only endpoint even with image
            assert mock_post.call_args[0][0].endswith("/api/generate")
            assert result["metadata"]["had_image"] == False
        finally:
            Path(tmp_path).unlink()


class TestOllamaRunnerMetadata:
    """Test suite for OllamaRunner metadata handling."""
    
    def test_metadata_includes_timing(self, mocker):
        """Test that metadata includes timing information."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "response": "Test",
            "total_duration": 1000000000,
            "load_duration": 100000000,
            "prompt_eval_count": 10,
            "eval_count": 20
        }
        mocker.patch('requests.post', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test")
        
        metadata = result["metadata"]
        assert "time_taken" in metadata
        assert "total_duration" in metadata
        assert "load_duration" in metadata
        assert metadata["model"] == "llama3"
    
    def test_metadata_includes_token_counts(self, mocker):
        """Test that metadata includes token counts."""
        mock_response = mocker.Mock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "response": "Test",
            "prompt_eval_count": 50,
            "eval_count": 100
        }
        mocker.patch('requests.post', return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test")
        
        metadata = result["metadata"]
        assert metadata["prompt_eval_count"] == 50
        assert metadata["eval_count"] == 100


class TestOllamaRunnerErrorHandling:
    """Test suite for OllamaRunner error handling."""
    
    def test_handle_http_error(self, mocker):
        """Test handling of HTTP errors."""
        import requests
        mock_response = mocker.Mock()
        mock_response.status_code = 500
        mock_response.raise_for_status.side_effect = requests.exceptions.HTTPError("Server error")
        mocker.patch('chartbench.runners.adapters.ollama.requests.post', 
                     return_value=mock_response)
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test")
        
        assert "Error" in result["response"]
    
    def test_handle_timeout(self, mocker):
        """Test handling of timeout."""
        import requests
        mocker.patch('requests.post', 
                     side_effect=requests.exceptions.Timeout("Request timeout"))
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test")
        
        assert "Error" in result["response"]
        assert "timeout" in result["response"].lower()
    
    def test_handle_connection_error(self, mocker):
        """Test handling of connection errors."""
        import requests
        mocker.patch('requests.post', 
                     side_effect=requests.exceptions.ConnectionError("Cannot connect"))
        
        config = {"model_name": "llama3"}
        runner = OllamaRunner(config)
        
        result = runner.generate("Test")
        
        assert "Error" in result["response"]

