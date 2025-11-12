#! /usr/bin/env python3
"""
tests for BaseRunner utility methods.
"""

import sys
from pathlib import Path
import tempfile
import base64
from typing import Optional
import pytest

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from chartbench.runners.base_runner import BaseRunner, RunnerFactory


class DummyRunner(BaseRunner):
    """Dummy runner for testing base class methods."""
    
    def __init__(self, config):
        super().__init__(config)
        self._is_available = config.get("_is_available", True)
    
    def generate(self, prompt: str, image_path: Optional[str] = None, system_prompt: Optional[str] = None):
        return {
            "response": "Test response",
            "raw_response": {"test": "data"},
            "metadata": {"model": self.model_name}
        }
    
    def is_available(self):
        return self._is_available


class TestBaseRunner:
    """Test suite for BaseRunner utility methods."""
    
    def test_runner_init_basic(self):
        """Test basic runner initialization."""
        config = {
            "model_name": "test-model",
            "type": "test"
        }
        runner = DummyRunner(config)
        
        assert runner.model_name == "test-model"
        assert runner.config == config
    
    def test_runner_init_with_options(self):
        """Test runner initialization with all options."""
        config = {
            "model_name": "test-model",
            "model_type": "vision",
            "supports_vision": True,
            "supports_thinking": True,
            "temperature": 0.7,
            "max_tokens": 2048
        }
        runner = DummyRunner(config)
        
        assert runner.model_name == "test-model"
        assert runner.model_type == "vision"
        assert runner.supports_vision == True
        assert runner.supports_thinking == True
        assert runner.temperature == 0.7
        assert runner.max_tokens == 2048
    
    def test_runner_init_defaults(self):
        """Test runner initialization with defaults."""
        config = {}
        runner = DummyRunner(config)
        
        assert runner.model_name == "unknown"
        assert runner.model_type == "text"
        assert runner.supports_vision == False
        assert runner.supports_thinking == False
        assert runner.temperature == 0.1
        assert runner.max_tokens == 1024
    
    def test_load_image_valid(self):
        """Test loading a valid image file."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        # Create a temporary image file
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(b'\x89PNG\r\n\x1a\n')  # PNG header
            tmp_path = tmp.name
        
        try:
            image_bytes = runner.load_image(tmp_path)
            assert image_bytes is not None
            assert len(image_bytes) > 0
        finally:
            Path(tmp_path).unlink()
    
    def test_load_image_nonexistent(self):
        """Test loading a nonexistent image file."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        image_bytes = runner.load_image("/nonexistent/path/image.png")
        assert image_bytes is None
    
    def test_encode_image_base64(self):
        """Test encoding image as base64."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        # Create a temporary image file
        test_data = b'\x89PNG\r\n\x1a\n'
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            tmp.write(test_data)
            tmp_path = tmp.name
        
        try:
            encoded = runner.encode_image_base64(tmp_path)
            assert encoded is not None
            
            # Verify it's valid base64
            decoded = base64.b64decode(encoded)
            assert decoded == test_data
        finally:
            Path(tmp_path).unlink()
    
    def test_encode_image_base64_nonexistent(self):
        """Test encoding nonexistent image."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        encoded = runner.encode_image_base64("/nonexistent/image.png")
        assert encoded is None
    
    def test_prepare_prompt_basic(self):
        """Test basic prompt preparation."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        task_config = {
            "prompt": "What is this chart?"
        }
        chart_metadata = {
            "chart_type": "bar",
            "description": "Sales data"
        }
        
        prompt = runner.prepare_prompt(task_config, chart_metadata)
        assert prompt == "What is this chart?"
    
    def test_prepare_prompt_with_context(self):
        """Test prompt preparation with context."""
        config = {
            "model_name": "test",
            "add_context": True
        }
        runner = DummyRunner(config)
        
        task_config = {
            "prompt": "What is this chart?"
        }
        chart_metadata = {
            "chart_type": "bar",
            "description": "Sales data"
        }
        
        prompt = runner.prepare_prompt(task_config, chart_metadata)
        assert "Chart Type: bar" in prompt
        assert "Description: Sales data" in prompt
        assert "What is this chart?" in prompt
    
    def test_prepare_prompt_no_context(self):
        """Test prompt preparation without context."""
        config = {
            "model_name": "test",
            "add_context": False
        }
        runner = DummyRunner(config)
        
        task_config = {
            "prompt": "What is this chart?"
        }
        chart_metadata = {
            "chart_type": "bar",
            "description": "Sales data"
        }
        
        prompt = runner.prepare_prompt(task_config, chart_metadata)
        assert "Chart Type" not in prompt
        assert prompt == "What is this chart?"
    
    def test_get_model_info(self):
        """Test getting model information."""
        config = {
            "model_name": "test-model",
            "model_type": "vision",
            "supports_vision": True,
            "supports_thinking": False
        }
        runner = DummyRunner(config)
        
        info = runner.get_model_info()
        assert info["model_name"] == "test-model"
        assert info["model_type"] == "vision"
        assert info["supports_vision"] == True
        assert info["supports_thinking"] == False
        assert "config" in info
    
    def test_is_available_true(self):
        """Test is_available returns True."""
        config = {"model_name": "test", "_is_available": True}
        runner = DummyRunner(config)
        
        assert runner.is_available() == True
    
    def test_is_available_false(self):
        """Test is_available returns False."""
        config = {"model_name": "test", "_is_available": False}
        runner = DummyRunner(config)
        
        assert runner.is_available() == False
    
    def test_generate_basic(self):
        """Test basic generation."""
        config = {"model_name": "test"}
        runner = DummyRunner(config)
        
        result = runner.generate("Test prompt")
        assert result["response"] == "Test response"
        assert "raw_response" in result
        assert "metadata" in result


class TestRunnerFactory:
    """Test suite for RunnerFactory."""
    
    def test_factory_create_ollama(self):
        """Test creating Ollama runner."""
        config = {
            "type": "ollama",
            "model_name": "llama3"
        }
        
        runner = RunnerFactory.create_runner(config)
        assert runner is not None
        assert runner.model_name == "llama3"
    
    def test_factory_unknown_type(self):
        """Test creating runner with unknown type."""
        config = {
            "type": "unknown_type",
            "model_name": "test"
        }
        
        with pytest.raises(ValueError, match="Unknown runner type"):
            RunnerFactory.create_runner(config)
    
    def test_factory_register_custom_runner(self):
        """Test registering a custom runner."""
        
        class CustomRunner(BaseRunner):
            def generate(self, prompt: str, image_path: Optional[str] = None, system_prompt: Optional[str] = None):
                return {"response": "custom", "metadata": {}}
            
            def is_available(self):
                return True
        
        # Register custom runner
        RunnerFactory.register_runner("custom", CustomRunner)
        
        # Verify it's registered
        assert "custom" in RunnerFactory._runners
        
        # Create instance
        config = {
            "type": "custom",
            "model_name": "custom-model"
        }
        runner = RunnerFactory.create_runner(config)
        assert isinstance(runner, CustomRunner)
    
    def test_factory_list_available_runners(self):
        """Test listing available runners."""
        runners = RunnerFactory.list_available_runners()
        assert isinstance(runners, list)
        assert "ollama" in runners


class TestRunnerConfiguration:
    """Test runner configuration handling."""
    
    def test_temperature_configuration(self):
        """Test temperature configuration."""
        configs = [
            {"temperature": 0.0},
            {"temperature": 0.5},
            {"temperature": 1.0},
        ]
        
        for config in configs:
            runner = DummyRunner(config)
            assert runner.temperature == config["temperature"]
    
    def test_max_tokens_configuration(self):
        """Test max_tokens configuration."""
        configs = [
            {"max_tokens": 512},
            {"max_tokens": 1024},
            {"max_tokens": 4096},
        ]
        
        for config in configs:
            runner = DummyRunner(config)
            assert runner.max_tokens == config["max_tokens"]
    
    def test_model_type_configuration(self):
        """Test model_type configuration."""
        types = ["text", "vision", "multimodal"]
        
        for model_type in types:
            config = {"model_type": model_type}
            runner = DummyRunner(config)
            assert runner.model_type == model_type
    
    def test_supports_vision_configuration(self):
        """Test supports_vision configuration."""
        for supports_vision in [True, False]:
            config = {"supports_vision": supports_vision}
            runner = DummyRunner(config)
            assert runner.supports_vision == supports_vision
    
    def test_supports_thinking_configuration(self):
        """Test supports_thinking configuration."""
        for supports_thinking in [True, False]:
            config = {"supports_thinking": supports_thinking}
            runner = DummyRunner(config)
            assert runner.supports_thinking == supports_thinking

