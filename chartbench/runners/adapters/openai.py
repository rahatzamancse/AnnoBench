"""
OpenAI adapter for ChartBench.
Supports both text-only and vision models (GPT-4 Vision, GPT-4o, etc.).
"""

import time
import os
from typing import Any, Dict, Optional, List
from openai import OpenAI

from ..base_runner import BaseRunner, RunnerFactory


class OpenAIRunner(BaseRunner):
    """Runner for OpenAI models (GPT-4, GPT-4 Vision, GPT-3.5, etc.)."""
    
    def __init__(self, config: Dict[str, Any]):
        """
        Initialize OpenAI runner.
        
        Args:
            config: Configuration dictionary containing:
                - model_name: Name of OpenAI model (e.g., "gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo")
                - api_key: OpenAI API key (or set OPENAI_API_KEY env var)
                - base_url: Optional custom API base URL
                - organization: Optional organization ID
                - temperature: Sampling temperature
                - max_tokens: Maximum tokens to generate
                - supports_vision: Whether model supports vision
        """
        super().__init__(config)
        
        # Get API key from config or environment
        api_key = config.get("api_key", os.environ.get("OPENAI_API_KEY"))
        if not api_key:
            raise ValueError("OpenAI API key must be provided in config or OPENAI_API_KEY environment variable")
        
        # Initialize OpenAI client
        client_kwargs = {"api_key": api_key}
        
        if config.get("base_url"):
            client_kwargs["base_url"] = config["base_url"]
        
        if config.get("organization"):
            client_kwargs["organization"] = config["organization"]
        
        self.client = OpenAI(**client_kwargs)
        
        # Determine if model supports vision based on config or model name
        vision_models = ["gpt-4o", "gpt-4-turbo", "gpt-4-vision", "gpt-4o-mini"]
        if not self.supports_vision:
            self.supports_vision = any(vm in self.model_name.lower() for vm in vision_models)
        
        # Default to 5 minutes timeout
        self.timeout = config.get("timeout", 300)
        
    def is_available(self) -> bool:
        """
        Check if OpenAI API is available.
        
        Returns:
            True if API is accessible, False otherwise
        """
        try:
            # Try to list models to check connectivity
            self.client.models.list()
            return True
        except Exception as e:
            print(f"OpenAI API not available: {e}")
            return False
    
    def generate(self, prompt: str, image_path: Optional[str] = None,
                 text_inputs: Optional[List[Dict[str, Any]]] = None,
                 system_prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Generate response from OpenAI model.
        
        Args:
            prompt: The prompt to send to the model
            image_path: Optional path to image file for vision models
            text_inputs: Optional list of text-based inputs (e.g., vegalite specs, d3 code)
            system_prompt: Optional system prompt
            
        Returns:
            Dictionary containing response and metadata
        """
        start_time = time.time()
        
        # Use the base class method for consistent formatting
        augmented_prompt = self.format_prompt_with_instructions(prompt, text_inputs)
        
        # Prepare messages
        messages = []
        
        if system_prompt:
            messages.append({
                "role": "system",
                "content": system_prompt
            })
        
        # Build user message
        if image_path and self.supports_vision:
            user_message = self._build_vision_message(augmented_prompt, image_path)
        else:
            user_message = {
                "role": "user",
                "content": augmented_prompt
            }
        
        messages.append(user_message)
        
        # Call OpenAI API
        try:
            response = self.client.chat.completions.create(
                model=self.model_name,
                messages=messages,
                temperature=self.temperature,
                max_tokens=self.max_tokens,
                timeout=self.timeout
            )
            
            end_time = time.time()
            
            # Extract response text
            response_text = response.choices[0].message.content if response.choices else ""
            
            # Build metadata
            metadata = {
                "model": self.model_name,
                "time_taken": end_time - start_time,
                "prompt_tokens": response.usage.prompt_tokens if response.usage else 0,
                "completion_tokens": response.usage.completion_tokens if response.usage else 0,
                "total_tokens": response.usage.total_tokens if response.usage else 0,
                "finish_reason": response.choices[0].finish_reason if response.choices else None,
                "had_image": image_path is not None and self.supports_vision,
                "text_inputs_provided": len(text_inputs) if text_inputs else 0
            }
            
            return {
                "response": response_text,
                "raw_response": response.model_dump() if hasattr(response, 'model_dump') else None,
                "metadata": metadata
            }
        
        except Exception as e:
            end_time = time.time()
            print(f"Error calling OpenAI API: {e}")
            return {
                "response": f"Error: {str(e)}",
                "raw_response": None,
                "metadata": {
                    "model": self.model_name,
                    "time_taken": end_time - start_time,
                    "error": str(e),
                    "had_image": image_path is not None and self.supports_vision,
                    "text_inputs_provided": len(text_inputs) if text_inputs else 0
                }
            }
    
    def _build_vision_message(self, prompt: str, image_path: str) -> Dict[str, Any]:
        """
        Build a vision message with both text and image.
        
        Args:
            prompt: The text prompt
            image_path: Path to the image file
            
        Returns:
            Message dictionary with content list containing text and image
        """
        # Load and encode image
        image_base64 = self.encode_image_base64(image_path)
        
        if not image_base64:
            # Fallback to text-only if image fails to load
            return {
                "role": "user",
                "content": prompt + "\n\n[Error: Could not load image]"
            }
        
        # Determine image format from file extension
        image_format = "png"
        if image_path.lower().endswith((".jpg", ".jpeg")):
            image_format = "jpeg"
        elif image_path.lower().endswith(".webp"):
            image_format = "webp"
        elif image_path.lower().endswith(".gif"):
            image_format = "gif"
        
        # Build message with image
        return {
            "role": "user",
            "content": [
                {
                    "type": "text",
                    "text": prompt
                },
                {
                    "type": "image_url",
                    "image_url": {
                        "url": f"data:image/{image_format};base64,{image_base64}"
                    }
                }
            ]
        }


# Register this runner
RunnerFactory.register_runner("openai", OpenAIRunner)

