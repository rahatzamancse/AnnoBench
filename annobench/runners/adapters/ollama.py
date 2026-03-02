"""
Ollama adapter for AnnoBench.
Supports both text-only and vision models running on Ollama.
"""

import time
from typing import Any, Dict, Optional, List
import requests
import base64

# Use relative import for base_runner
from ..base_runner import BaseRunner, RunnerFactory


class OllamaRunner(BaseRunner):
    """Runner for Ollama models (local or remote)."""
    
    def __init__(self, config: Dict[str, Any]):
        """
        Initialize Ollama runner.
        
        Args:
            config: Configuration dictionary containing:
                - model_name: Name of Ollama model (e.g., "llama3.2-vision", "llama3")
                - base_url: Ollama API URL (default: "http://localhost:11434")
                - temperature: Sampling temperature
                - max_tokens: Maximum tokens to generate
                - supports_vision: Whether model supports vision
        """
        super().__init__(config)
        
        self.base_url = config.get("base_url", "http://localhost:11434")
        self.api_endpoint = f"{self.base_url}/api/generate"
        self.chat_endpoint = f"{self.base_url}/api/chat"
        
        # Determine if model supports vision based on config or model name
        vision_keywords = ["vision", "llava", "bakllava", "multimodal"]
        if not self.supports_vision:
            self.supports_vision = any(keyword in self.model_name.lower() 
                                      for keyword in vision_keywords)
        
        # Determine if model supports image generation based on config
        # Note: Most Ollama models cannot generate images, this must be explicitly enabled
        if not self.supports_image_generation:
            self.supports_image_generation = config.get("supports_image_generation", False)
        
        # Default to 10 minutes timeout for slow models
        self.timeout = config.get("timeout", 600)
        
    def is_available(self) -> bool:
        """
        Check if Ollama service is available.
        
        Returns:
            True if Ollama is accessible, False otherwise
        """
        try:
            response = requests.get(f"{self.base_url}/api/tags", timeout=5)
            return response.status_code == 200
        except Exception as e:
            print(f"Ollama not available: {e}")
            return False
    
    def generate(self, prompt: str, image_path: Optional[str] = None,
                 text_inputs: Optional[List[Dict[str, Any]]] = None,
                 system_prompt: Optional[str] = None,
                 output_format: Optional[str] = None,
                 chart_description: Optional[str] = None) -> Dict[str, Any]:
        """
        Generate response from Ollama model.
        
        Args:
            prompt: The prompt to send to the model
            image_path: Optional path to image file for vision models
            text_inputs: Optional list of text-based inputs (e.g., vegalite specs, d3 code)
            system_prompt: Optional system prompt
            output_format: Optional expected output format (e.g., "vegalite", "svg", "raster")
            chart_description: Optional chart description to include in prompt context
            
        Returns:
            Dictionary containing response and metadata
        """
        start_time = time.time()
        
        augmented_prompt = self.format_prompt_with_instructions(prompt, text_inputs, output_format, chart_description)
        
        # Prepare request based on whether we have an image
        if image_path and self.supports_vision:
            response_data = self._generate_with_image(augmented_prompt, image_path, system_prompt)
        else:
            response_data = self._generate_text_only(augmented_prompt, system_prompt)
        
        end_time = time.time()
        
        # Extract response text
        response_text = response_data.get("response", "")
        
        # Build metadata
        metadata = {
            "model": self.model_name,
            "time_taken": end_time - start_time,
            "total_duration": response_data.get("total_duration", 0),
            "load_duration": response_data.get("load_duration", 0),
            "prompt_eval_count": response_data.get("prompt_eval_count", 0),
            "eval_count": response_data.get("eval_count", 0),
            "had_image": image_path is not None and self.supports_vision,
            "text_inputs_provided": len(text_inputs) if text_inputs else 0
        }
        
        return {
            "response": response_text,
            "raw_response": response_data,
            "metadata": metadata
        }
    
    def _generate_text_only(self, prompt: str, 
                           system_prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Generate response for text-only prompt.
        
        Args:
            prompt: The prompt
            system_prompt: Optional system prompt
            
        Returns:
            Response dictionary from Ollama
        """
        payload = {
            "model": self.model_name,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": self.temperature,
                "num_predict": self.max_tokens
            }
        }
        
        if system_prompt:
            payload["system"] = system_prompt
        
        try:
            response = requests.post(
                self.api_endpoint,
                json=payload,
                timeout=self.timeout
            )
            response.raise_for_status()
            return response.json()
        
        except requests.exceptions.RequestException as e:
            print(f"Error calling Ollama API: {e}")
            return {
                "response": f"Error: {str(e)}",
                "error": str(e)
            }
    
    def _generate_with_image(self, prompt: str, image_path: str,
                            system_prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Generate response with image for vision models.
        
        Args:
            prompt: The prompt
            image_path: Path to image file
            system_prompt: Optional system prompt
            
        Returns:
            Response dictionary from Ollama
        """
        # Load and encode image
        image_bytes = self.load_image(image_path)
        if not image_bytes:
            return {
                "response": "Error: Could not load image",
                "error": "Image loading failed"
            }
        
        # For Ollama vision models, we use the chat endpoint with images
        messages = []
        
        if system_prompt:
            messages.append({
                "role": "system",
                "content": system_prompt
            })
        
        # Encode image as base64
        image_base64 = base64.b64encode(image_bytes).decode('utf-8')
        
        messages.append({
            "role": "user",
            "content": prompt,
            "images": [image_base64]
        })
        
        payload = {
            "model": self.model_name,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": self.temperature,
                "num_predict": self.max_tokens
            }
        }
        
        try:
            response = requests.post(
                self.chat_endpoint,
                json=payload,
                timeout=self.timeout,
                stream=False
            )
            response.raise_for_status()
            result = response.json()
            
            # Extract message content from chat response
            if "message" in result and "content" in result["message"]:
                result["response"] = result["message"]["content"]
            
            return result
        
        except requests.exceptions.RequestException as e:
            print(f"Error calling Ollama API with image: {e}")
            return {
                "response": f"Error: {str(e)}",
                "error": str(e)
            }
    
# Register this runner
RunnerFactory.register_runner("ollama", OllamaRunner)

