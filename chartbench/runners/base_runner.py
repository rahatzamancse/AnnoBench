"""
Base runner class for ChartBench.
All model adapters should inherit from this class.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional
from pathlib import Path
import base64


FORMAT_INSTRUCTIONS = """
Provide your answer in this exact format:
ANSWER: [your direct answer here]

Remember:
- Give ONLY the direct answer, no explanations
- For numbers: just the number (e.g., ANSWER: 42)
- For chart types: just the type (e.g., ANSWER: bar chart)
- For comparisons: brief statement (e.g., ANSWER: A is higher than B)
"""
        


class BaseRunner(ABC):
    """Base class for all model runners."""
    
    def __init__(self, config: Dict[str, Any]):
        """
        Initialize runner with configuration.
        
        Args:
            config: Dictionary containing runner configuration
        """
        self.config = config
        self.model_name = config.get("model_name", "unknown")
        self.model_type = config.get("model_type", "text")  # text, vision, multimodal
        self.supports_vision = config.get("supports_vision", False)
        self.supports_thinking = config.get("supports_thinking", False)
        self.temperature = config.get("temperature", 0.1)
        self.max_tokens = config.get("max_tokens", 1024)
        
    @abstractmethod
    def generate(self, prompt: str, image_path: Optional[str] = None, 
                 text_inputs: Optional[List[Dict[str, Any]]] = None,
                 system_prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Generate response from model.
        
        Args:
            prompt: The prompt to send to the model
            image_path: Optional path to image file for vision models
            text_inputs: Optional list of text-based inputs (e.g., vegalite specs, d3 code)
                         Each item should be a dict with 'type' and 'content' keys
            system_prompt: Optional system prompt
            
        Returns:
            Dictionary containing:
                - response: str model response
                - raw_response: Any raw response from API
                - metadata: Dict with additional info (tokens, time, etc.)
        """
        pass
    
    @abstractmethod
    def is_available(self) -> bool:
        """
        Check if the model/service is available.
        
        Returns:
            True if model is available, False otherwise
        """
        pass
    
    def load_image(self, image_path: str) -> Optional[bytes]:
        """
        Load image file as bytes.
        
        Args:
            image_path: Path to image file
            
        Returns:
            Image bytes or None if failed
        """
        try:
            path = Path(image_path)
            if not path.exists():
                print(f"Warning: Image file not found: {image_path}")
                return None
            
            with open(path, 'rb') as f:
                return f.read()
        except Exception as e:
            print(f"Error loading image {image_path}: {e}")
            return None
    
    def encode_image_base64(self, image_path: str) -> Optional[str]:
        """
        Encode image as base64 string.
        
        Args:
            image_path: Path to image file
            
        Returns:
            Base64 encoded string or None if failed
        """
        image_bytes = self.load_image(image_path)
        if image_bytes:
            return base64.b64encode(image_bytes).decode('utf-8')
        return None
    
    def prepare_prompt(self, task_config: Dict[str, Any], 
                      chart_metadata: Dict[str, Any]) -> str:
        """
        Prepare prompt from task configuration.
        
        Args:
            task_config: Task configuration
            chart_metadata: Chart metadata
            
        Returns:
            Formatted prompt string
        """
        prompt = task_config.get("prompt", "")
        
        # Add context if needed
        if self.config.get("add_context", False):
            context = f"Chart Type: {chart_metadata.get('chart_type', 'unknown')}\n"
            context += f"Description: {chart_metadata.get('description', '')}\n\n"
            prompt = context + prompt
        
        return prompt
    
    def format_prompt_with_instructions(self, prompt: str, 
                                       text_inputs: Optional[List[Dict[str, Any]]] = None) -> str:
        """
        Format prompt with structured output instructions.
        This is the standard method for preparing prompts across all runners.
        
        Args:
            prompt: The original prompt/question
            text_inputs: Optional list of text-based inputs (e.g., vegalite specs, d3 code)
            
        Returns:
            Formatted prompt with clear output structure requirements
        """
        # Build context from text inputs
        context_parts = []
        
        if text_inputs:
            for text_input in text_inputs:
                input_type = text_input.get("type", "unknown")
                content = text_input.get("content", "")
                
                if input_type == "vegalite":
                    context_parts.append(f"Vega-Lite Specification:\n```json\n{content}\n```\n")
                elif input_type == "vega":
                    context_parts.append(f"Vega Specification:\n```json\n{content}\n```\n")
                elif input_type == "d3":
                    context_parts.append(f"D3 Code:\n```javascript\n{content}\n```\n")
                elif input_type == "svg":
                    context_parts.append(f"SVG Code:\n```xml\n{content}\n```\n")
                elif input_type == "ggplot2":
                    context_parts.append(f"ggplot2 Code:\n```r\n{content}\n```\n")
                else:
                    context_parts.append(f"{input_type.upper()} Content:\n{content}\n")
        
        # Add clear formatting instructions
        formatted_prompt = []
        
        if context_parts:
            formatted_prompt.extend(context_parts)
            formatted_prompt.append("")
        
        formatted_prompt.append(f"Question: {prompt}\n")
        formatted_prompt.append(FORMAT_INSTRUCTIONS)
        return "\n".join(formatted_prompt)
    
    def get_model_info(self) -> Dict[str, Any]:
        """
        Get information about the model.
        
        Returns:
            Dictionary with model information
        """
        return {
            "model_name": self.model_name,
            "model_type": self.model_type,
            "supports_vision": self.supports_vision,
            "supports_thinking": self.supports_thinking,
            "config": self.config
        }


class RunnerFactory:
    """Factory for creating appropriate runners based on configuration."""
    
    _runners = {}
    
    @classmethod
    def register_runner(cls, runner_type: str, runner_class):
        """Register a runner class for a specific type."""
        cls._runners[runner_type] = runner_class
    
    @classmethod
    def create_runner(cls, config: Dict[str, Any]) -> BaseRunner:
        """
        Create appropriate runner based on configuration.
        
        Args:
            config: Configuration dictionary with 'type' field
            
        Returns:
            Appropriate runner instance
        """
        runner_type = config.get("type", "unknown")
        
        runner_class = cls._runners.get(runner_type)
        if not runner_class:
            raise ValueError(f"Unknown runner type: {runner_type}")
        
        return runner_class(config)
    
    @classmethod
    def list_available_runners(cls) -> List[str]:
        """
        List all registered runner types.
        
        Returns:
            List of runner type names
        """
        return list(cls._runners.keys())

