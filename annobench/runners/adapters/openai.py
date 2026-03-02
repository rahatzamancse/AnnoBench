"""
OpenAI adapter for AnnoBench.
Uses the Responses API (client.responses.create) for all interactions.
Supports text, vision, and image generation via built-in tools.
"""

import base64
import time
import os
import tempfile
from pathlib import Path
from typing import Any, Dict, Optional, List, Tuple
from openai import OpenAI
from PIL import Image
from PIL.Image import Resampling

from ..base_runner import BaseRunner, RunnerFactory


SUPPORTED_OUTPUT_SIZES: Dict[str, Tuple[int, int]] = {
    "1024x1024": (1024, 1024),
    "1536x1024": (1536, 1024),
    "1024x1536": (1024, 1536),
}

VISION_MODELS = [
    "gpt-5.2", "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano",
    "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano",
    "gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-4-vision",
    "o3", "o4-mini", "o3-mini",
]


class OpenAIRunner(BaseRunner):
    """Runner for OpenAI models using the Responses API."""
    
    def __init__(self, config: Dict[str, Any]):
        super().__init__(config)
        
        api_key = config.get("api_key", os.environ.get("OPENAI_API_KEY"))
        if not api_key:
            raise ValueError("OpenAI API key must be provided in config or OPENAI_API_KEY environment variable")
        
        client_kwargs = {"api_key": api_key}
        
        if config.get("base_url"):
            client_kwargs["base_url"] = config["base_url"]
        
        if config.get("organization"):
            client_kwargs["organization"] = config["organization"]
        
        self.client = OpenAI(**client_kwargs)
        
        if not self.supports_vision:
            self.supports_vision = any(vm in self.model_name.lower() for vm in VISION_MODELS)
        
        if not self.supports_image_generation:
            self.supports_image_generation = config.get("supports_image_generation", True)
        
        self.image_generation_model = config.get("image_generation_model", "gpt-image-1.5")
        self.timeout = config.get("timeout", 300)
        
    def is_available(self) -> bool:
        try:
            self.client.models.list()
            return True
        except Exception as e:
            print(f"OpenAI API not available: {e}")
            return False
    
    def generate(self, prompt: str, image_path: Optional[str] = None,
                 text_inputs: Optional[List[Dict[str, Any]]] = None,
                 system_prompt: Optional[str] = None,
                 output_format: Optional[str] = None,
                 chart_description: Optional[str] = None) -> Dict[str, Any]:
        start_time = time.time()
        
        augmented_prompt = self.format_prompt_with_instructions(prompt, text_inputs, output_format, chart_description)
        
        if self.supports_image_generation and output_format == "raster":
            return self._generate_image(augmented_prompt, image_path, start_time)
        
        input_content = self._build_input(augmented_prompt, image_path)
        
        kwargs: Dict[str, Any] = {
            "model": self.model_name,
            "input": input_content,
            "temperature": self.temperature,
            "max_output_tokens": self.max_tokens,
            "store": False,
        }
        
        if system_prompt:
            kwargs["instructions"] = system_prompt
        
        try:
            response = self.client.responses.create(**kwargs, timeout=self.timeout)
            
            end_time = time.time()
            
            response_text = response.output_text if hasattr(response, 'output_text') else ""
            
            usage = response.usage
            metadata = {
                "model": self.model_name,
                "time_taken": end_time - start_time,
                "input_tokens": usage.input_tokens if usage else 0,
                "output_tokens": usage.output_tokens if usage else 0,
                "total_tokens": usage.total_tokens if usage else 0,
                "prompt_tokens": usage.input_tokens if usage else 0,
                "completion_tokens": usage.output_tokens if usage else 0,
                "status": response.status,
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
            print(f"Error calling OpenAI Responses API: {e}")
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
    
    @staticmethod
    def _get_closest_output_size(image_path: str) -> str:
        """Pick the supported output size whose aspect ratio is closest to the input image."""
        with Image.open(image_path) as img:
            w, h = img.size
        input_ratio = w / h

        best_size = "1024x1024"
        best_diff = float("inf")
        for size_str, (sw, sh) in SUPPORTED_OUTPUT_SIZES.items():
            diff = abs(input_ratio - sw / sh)
            if diff < best_diff:
                best_diff = diff
                best_size = size_str
        return best_size

    @staticmethod
    def _resize_to_output_aspect(image_path: str, output_size: str) -> str:
        """Resize (fit + pad) the input image to match the target output aspect ratio.

        Returns the path to the resized image (a temp file), or the original
        path if no resize was needed.
        """
        tw, th = SUPPORTED_OUTPUT_SIZES[output_size]
        target_ratio = tw / th

        with Image.open(image_path) as img:
            w, h = img.size
            if abs(w / h - target_ratio) < 0.01:
                return image_path

            scale = min(tw / w, th / h)
            new_w, new_h = int(w * scale), int(h * scale)

            resized = img.convert("RGB").resize((new_w, new_h), Resampling.LANCZOS)
            canvas = Image.new("RGB", (tw, th), (255, 255, 255))
            canvas.paste(resized, ((tw - new_w) // 2, (th - new_h) // 2))

        tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
        canvas.save(tmp, format="PNG")
        tmp.close()
        return tmp.name

    def _generate_image(
        self, 
        prompt: str, 
        source_image_path: Optional[str],
        start_time: float
    ) -> Dict[str, Any]:
        """Generate or edit an image using the Responses API image_generation tool."""
        resized_path: Optional[str] = None
        try:
            input_content: Any
            output_size = "1024x1024"

            if source_image_path:
                img_path = Path(source_image_path)
                if not img_path.exists():
                    raise ValueError(f"Could not find source image: {source_image_path}")

                output_size = self._get_closest_output_size(source_image_path)
                resized_path = self._resize_to_output_aspect(source_image_path, output_size)

                image_base64 = self.encode_image_base64(resized_path)
                if not image_base64:
                    raise ValueError(f"Failed to encode image: {source_image_path}")

                image_format = self._get_image_format(resized_path)

                input_content = [{
                    "role": "user",
                    "content": [
                        {
                            "type": "input_image",
                            "image_url": f"data:image/{image_format};base64,{image_base64}",
                        },
                        {
                            "type": "input_text",
                            "text": prompt,
                        },
                    ],
                }]
            else:
                input_content = prompt
            
            response = self.client.responses.create(
                model=self.model_name,
                input=input_content,
                tools=[{
                    "type": "image_generation",
                    "model": self.image_generation_model,
                    "size": output_size,
                }],
                store=False,
                timeout=self.timeout,
            )
            
            end_time = time.time()
            
            image_results = [
                output.result
                for output in response.output
                if output.type == "image_generation_call"
            ]
            
            if not image_results:
                raise ValueError("No image data in response")
            
            img_bytes = base64.b64decode(image_results[0])
            
            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                f.write(img_bytes)
                output_path = f.name
            
            usage = response.usage
            metadata = {
                "model": self.model_name,
                "image_generation_model": self.image_generation_model,
                "time_taken": end_time - start_time,
                "input_tokens": usage.input_tokens if usage else 0,
                "output_tokens": usage.output_tokens if usage else 0,
                "total_tokens": usage.total_tokens if usage else 0,
                "had_image": source_image_path is not None,
                "image_generation_used": True,
                "output_image_path": output_path,
                "output_size": output_size,
            }
            
            return {
                "response": "[IMAGE_OUTPUT]",
                "raw_response": None,
                "metadata": metadata
            }
                
        except Exception as e:
            end_time = time.time()
            print(f"Error generating image with OpenAI: {e}")
            
            return {
                "response": f"Error generating image: {str(e)}",
                "raw_response": None,
                "metadata": {
                    "model": self.model_name,
                    "time_taken": end_time - start_time,
                    "error": str(e),
                    "had_image": source_image_path is not None,
                    "image_generation_attempted": True,
                    "image_generation_failed": True
                }
            }
        finally:
            if resized_path and resized_path != source_image_path:
                try:
                    os.unlink(resized_path)
                except OSError:
                    pass
    
    def _build_input(self, prompt: str, image_path: Optional[str]) -> Any:
        """Build the input parameter for responses.create()."""
        if not image_path or not self.supports_vision:
            return prompt
        
        image_base64 = self.encode_image_base64(image_path)
        
        if not image_base64:
            return prompt + "\n\n[Error: Could not load image]"
        
        image_format = self._get_image_format(image_path)
        
        return [{
            "role": "user",
            "content": [
                {
                    "type": "input_text",
                    "text": prompt,
                },
                {
                    "type": "input_image",
                    "image_url": f"data:image/{image_format};base64,{image_base64}",
                },
            ],
        }]
    
    @staticmethod
    def _get_image_format(image_path: str) -> str:
        ext = image_path.lower().rsplit(".", 1)[-1] if "." in image_path else "png"
        return {"jpg": "jpeg", "jpeg": "jpeg", "webp": "webp", "gif": "gif"}.get(ext, "png")


RunnerFactory.register_runner("openai", OpenAIRunner)
