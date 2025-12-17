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

ANNOTATION_FORMAT_INSTRUCTIONS = {
    "vegalite": """
Add annotations to the chart by modifying the Vega-Lite specification.
Return the COMPLETE modified Vega-Lite specification as valid JSON.

Common annotation techniques in Vega-Lite:
- Text annotations: Add a layer with mark: "text"
- Reference lines: Add a layer with mark: "rule"
- Highlights: Add a layer with mark: "rect" and low opacity
- Arrows: Use rule marks with custom stroke properties

Format your response as:
```json
{
  "$schema": "...",
  ... complete spec with annotations ...
}
```
""",
    "vega": """
Add annotations to the chart by modifying the Vega specification.
Return the COMPLETE modified Vega specification as valid JSON.

Common annotation techniques in Vega:
- Text annotations: Add marks with type: "text"
- Reference lines: Add marks with type: "rule"
- Shapes: Add marks with type: "rect", "symbol", etc.

Format your response as:
```json
{
  "$schema": "...",
  ... complete spec with annotations ...
}
```
""",
    "svg": """
Add annotations to the chart by modifying the SVG code.
Return the COMPLETE modified SVG with annotations.

Common annotation techniques in SVG:
- Text: <text x="..." y="...">Label</text>
- Lines: <line x1="..." y1="..." x2="..." y2="..." />
- Arrows: Use <marker> definitions with <line> or <path>
- Rectangles: <rect x="..." y="..." width="..." height="..." />
- Circles: <circle cx="..." cy="..." r="..." />

Format your response as:
```xml
<svg ...>
  ... complete SVG with annotations ...
</svg>
```
""",
    "d3": """
Add annotations to the chart by modifying the D3.js code.
Return the COMPLETE modified D3 code with annotations.

Common annotation techniques in D3:
- Text: svg.append("text").attr("x", ...).attr("y", ...).text("...")
- Lines: svg.append("line").attr("x1", ...).attr("y1", ...).attr("x2", ...).attr("y2", ...)
- Arrows: Define markers and apply to lines
- Shapes: svg.append("rect"), svg.append("circle"), etc.

You may also use the d3-annotation library if appropriate.

Format your response as:
```javascript
// Complete D3 code with annotations
...
```
""",
    "image": """
I will provide you with a chart image. Describe the annotations you would add to address the task.
Since you cannot directly modify images, provide a detailed description of:
1. What annotations to add (arrows, text, highlights, etc.)
2. Where each annotation should be placed
3. What each annotation should contain/point to

Format your response as a structured description that could be used to manually add annotations.
""",
    "raster": """
I will provide you with a chart image. You need to describe annotations to be added to this image.

OUTPUT FORMAT: You MUST respond with a JSON object containing an array of annotations.
Each annotation should specify:
- type: One of "arrow", "text", "rectangle", "circle", "line"
- For text annotations: Include "text" (the label), "x" and "y" (position as fraction 0-1 of image size)
- For arrow annotations: Include "x1", "y1" (start), "x2", "y2" (end pointing at target), all as fractions 0-1
- For rectangle annotations: Include "x", "y", "width", "height" (all as fractions 0-1)
- For circle annotations: Include "cx", "cy" (center), "radius" (all as fractions 0-1)
- For line annotations: Include "x1", "y1", "x2", "y2" (all as fractions 0-1)
- Optionally include "color" (e.g., "red", "#FF0000") and "font_size" for text

Example response format:
```json
{
  "annotations": [
    {"type": "arrow", "x1": 0.3, "y1": 0.5, "x2": 0.5, "y2": 0.2, "color": "red"},
    {"type": "text", "text": "Peak Value", "x": 0.55, "y": 0.15, "color": "red", "font_size": 14},
    {"type": "rectangle", "x": 0.4, "y": 0.1, "width": 0.2, "height": 0.3, "color": "blue"}
  ]
}
```

IMPORTANT: 
- All coordinates are FRACTIONS (0-1) relative to image dimensions
- (0,0) is TOP-LEFT corner, (1,1) is BOTTOM-RIGHT corner
- For arrows, (x2,y2) should be the point that touches the target
- Output ONLY the JSON, no other text
""",
}
        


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
    
    def format_prompt_with_instructions(self, prompt: str, 
                                       text_inputs: Optional[List[Dict[str, Any]]] = None,
                                       task_type: str = "qa") -> str:
        """
        Format prompt with structured output instructions.
        This is the standard method for preparing prompts across all runners.
        
        Args:
            prompt: The original prompt/question
            text_inputs: Optional list of text-based inputs (e.g., vegalite specs, d3 code)
            task_type: Type of task ("qa" or "annotation")
            
        Returns:
            Formatted prompt with clear output structure requirements
        """
        # Build context from text inputs
        context_parts = []
        output_format = None
        
        if text_inputs:
            for text_input in text_inputs:
                input_type = text_input.get("type", "unknown")
                content = text_input.get("content", "")
                
                if input_type == "vegalite":
                    context_parts.append(f"Vega-Lite Specification:\n```json\n{content}\n```\n")
                    output_format = output_format or "vegalite"
                elif input_type == "vega":
                    context_parts.append(f"Vega Specification:\n```json\n{content}\n```\n")
                    output_format = output_format or "vega"
                elif input_type == "d3":
                    context_parts.append(f"D3 Code:\n```javascript\n{content}\n```\n")
                    output_format = output_format or "d3"
                elif input_type == "svg":
                    context_parts.append(f"SVG Code:\n```xml\n{content}\n```\n")
                    output_format = output_format or "svg"
                elif input_type == "ggplot2":
                    context_parts.append(f"ggplot2 Code:\n```r\n{content}\n```\n")
                else:
                    context_parts.append(f"{input_type.upper()} Content:\n{content}\n")
        
        # Add clear formatting instructions
        formatted_prompt = []
        
        if context_parts:
            formatted_prompt.extend(context_parts)
            formatted_prompt.append("")
        
        formatted_prompt.append(f"Task: {prompt}\n")
        
        # Choose appropriate instructions based on task type
        if task_type == "annotation":
            # Use annotation-specific instructions
            if output_format and output_format in ANNOTATION_FORMAT_INSTRUCTIONS:
                formatted_prompt.append(ANNOTATION_FORMAT_INSTRUCTIONS[output_format])
            else:
                # Default to image-based annotation instructions
                formatted_prompt.append(ANNOTATION_FORMAT_INSTRUCTIONS["image"])
        else:
            formatted_prompt.append(FORMAT_INSTRUCTIONS)
        
        return "\n".join(formatted_prompt)
    
    def format_annotation_prompt(
        self, 
        prompt: str, 
        text_inputs: Optional[List[Dict[str, Any]]] = None,
        output_format: Optional[str] = None
    ) -> str:
        """
        Format prompt specifically for annotation tasks.
        
        Args:
            prompt: The annotation task description
            text_inputs: Chart content (specs, code, etc.)
            output_format: Desired output format (vegalite, vega, svg, d3, image)
            
        Returns:
            Formatted prompt for annotation task
        """
        formatted_prompt = []
        
        # Add chart content
        if text_inputs:
            for text_input in text_inputs:
                input_type = text_input.get("type", "unknown")
                content = text_input.get("content", "")
                
                if input_type == "vegalite":
                    formatted_prompt.append(f"Original Vega-Lite Specification:\n```json\n{content}\n```\n")
                elif input_type == "vega":
                    formatted_prompt.append(f"Original Vega Specification:\n```json\n{content}\n```\n")
                elif input_type == "d3":
                    formatted_prompt.append(f"Original D3 Code:\n```javascript\n{content}\n```\n")
                elif input_type == "svg":
                    formatted_prompt.append(f"Original SVG:\n```xml\n{content}\n```\n")
                else:
                    formatted_prompt.append(f"Original {input_type.upper()} Content:\n{content}\n")
        
        formatted_prompt.append(f"\nAnnotation Task: {prompt}\n")
        
        # Add format-specific instructions
        if output_format and output_format in ANNOTATION_FORMAT_INSTRUCTIONS:
            formatted_prompt.append(ANNOTATION_FORMAT_INSTRUCTIONS[output_format])
        elif text_inputs:
            # Infer from input type
            first_type = text_inputs[0].get("type", "")
            if first_type in ANNOTATION_FORMAT_INSTRUCTIONS:
                formatted_prompt.append(ANNOTATION_FORMAT_INSTRUCTIONS[first_type])
        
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

