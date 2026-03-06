"""
LLM Runner -- domain-specific orchestrator for AnnoBench tasks.

Owns an :class:`~annobench.models.LLMModel` instance and handles all
prompt formatting, output-format routing, and metadata assembly.
"""

import base64
import tempfile
from pathlib import Path
from typing import Any, Self

from annobench.models import LLMModel, ModelFactory

TEXT_OUTPUT_INSTRUCTIONS = """
Provide your answer in this exact format:
ANSWER: [your direct answer here]

Remember:
- Give ONLY the direct answer, no explanations

EXAMPLE:
- For numbers: just the number (e.g., ANSWER: 42)
- For chart types: just the type (e.g., ANSWER: bar chart)
- For comparisons: brief statement (e.g., ANSWER: A is higher than B, or ANSWER: A > B)
"""

CODE_IMAGE_OUTPUT_INSTRUCTIONS: dict[str, str] = {
    "vegalite": """
Provide the vegalite specification with the changes asked. Use vegalite specification, not vega specification.
Return the COMPLETE modified Vega-Lite specification as valid JSON.

Format your response as:
```json
{
  "$schema": "...",
  ... complete spec with asked changes ...
}
```
""",
    "vega": """
Provide the vega specification with the changes asked. Use vega specification, not vegalite specification.
Return the COMPLETE modified Vega specification as valid JSON.

Format your response as:
```json
{
  "$schema": "...",
  ... complete spec with asked changes ...
}
```
""",
    "svg": """
Provide the SVG code with the changes asked.
Return the COMPLETE modified SVG code.

Format your response as:
```xml
<svg ...>
  ... complete SVG code with asked changes ...
</svg>
```
""",
    "d3": """
Provide the D3.js code with the changes asked.
Return the COMPLETE modified D3.js code with asked changes.

Format your response as:
```javascript
// Complete D3.js code with asked changes
...
```
""",
    "ggplot2": """
Provide the ggplot2 code with the changes asked.
Return the COMPLETE modified ggplot2 code.

Format your response as:
```r
library(ggplot2)
# ... complete ggplot2 code with asked changes ...
```
""",
    "raster": """
I will provide you with a visualization chart image, and possibly some code. Your task is to modify the image according to the task instructions.
You must only return the modified image as your response. Do not include any text in your response.
""",
}


class LLMRunner:
    """Domain-specific runner that delegates to a generic :class:`LLMModel`."""

    def __init__(
        self,
        model: LLMModel,
        /,
        *,
        config: dict[str, Any] | None = None,
    ) -> None:
        self.model = model
        self.config = config or {}

        self.model_name: str = self.model.name
        self.model_type: str = self.config.get("model_type", "text")
        self.supports_thinking: bool = self.config.get("supports_thinking", False)
        self.temperature: float = self.config.get("temperature", 0.1)
        self.max_tokens: int = self.config.get("max_tokens", 1024)

    @classmethod
    def from_config(cls, config: dict[str, Any], /) -> Self:
        """Create an :class:`LLMRunner` from a flat configuration dict.

        Instantiates the appropriate :class:`LLMModel` via the
        :class:`ModelFactory` and wraps it.
        """
        model = ModelFactory.create(config)
        return cls(model, config=config)

    # -- delegated properties ------------------------------------------------

    @property
    def supports_vision(self) -> bool:
        return self.model.supports_vision

    @property
    def supports_image_generation(self) -> bool:
        return self.model.supports_image_generation

    # -- public API ----------------------------------------------------------

    def is_available(self) -> bool:
        return self.model.is_available()

    def generate(
        self,
        prompt: str,
        image_path: str | None = None,
        text_inputs: list[dict[str, Any]] | None = None,
        system_prompt: str | None = None,
        output_type: str | None = None,
        chart_description: str | None = None,
    ) -> dict[str, Any]:
        """Run a benchmark task through the underlying model.

        Handles prompt formatting, text-vs-image routing, and metadata
        assembly so that :class:`LLMModel` implementations stay generic.
        """
        augmented_prompt = self.format_prompt_with_instructions(
            prompt, text_inputs, output_type, chart_description,
        )
        full_prompt = self.format_full_prompt(
            user_prompt=augmented_prompt,
            system_prompt=system_prompt,
            image_paths=[image_path] if image_path else None,
        )

        if self.supports_image_generation and output_type == "raster":
            return self._route_image_generation(
                augmented_prompt,
                image_path,
                full_prompt=full_prompt,
            )

        images: list[str] | None = [image_path] if image_path else None
        model_resp = self.model.generate_text(
            augmented_prompt,
            images=images,
            system_prompt=system_prompt,
            temperature=self.temperature,
            max_tokens=self.max_tokens,
        )

        metadata: dict[str, Any] = {"full_prompt": full_prompt}
        if model_resp.usage:
            metadata |= {
                "input_tokens": model_resp.usage.input_tokens,
                "output_tokens": model_resp.usage.output_tokens,
                "total_tokens": model_resp.usage.total_tokens,
            }

        return {
            "response": model_resp.text,
            "raw_response": model_resp.raw,
            "metadata": metadata,
        }

    def get_model_info(self) -> dict[str, Any]:
        sensitive_keys = {"api_key", "api_secret", "token", "password", "secret"}
        promoted_keys = {
            "model_name", "model_type", "supports_vision",
            "supports_image_generation", "supports_thinking",
        }
        safe_config = {
            k: v
            for k, v in self.config.items()
            if k.lower() not in sensitive_keys
            and not k.lower().endswith("_key")
            and k not in promoted_keys
        }
        return {
            "model_name": self.model_name,
            "model_type": self.model_type,
            "supports_vision": self.supports_vision,
            "supports_image_generation": self.supports_image_generation,
            "supports_thinking": self.supports_thinking,
            "config": safe_config,
        }

    # -- prompt formatting (domain-specific) ---------------------------------

    @staticmethod
    def format_prompt_with_instructions(
        prompt: str,
        text_inputs: list[dict[str, Any]] | None = None,
        output_type: str | None = None,
        chart_description: str | None = None,
    ) -> str:
        context_parts: list[str] = []

        if text_inputs:
            _FORMAT_MAP: dict[str, tuple[str, str]] = {
                "vegalite": ("Vega-Lite Specification", "json"),
                "vega":     ("Vega Specification", "json"),
                "d3":       ("D3 Code", "javascript"),
                "svg":      ("SVG Code", "xml"),
                "ggplot2":  ("ggplot2 Code", "r"),
            }
            for text_input in text_inputs:
                input_type = text_input.get("type", "unknown")
                content = text_input.get("content", "")
                if input_type in _FORMAT_MAP:
                    label, lang = _FORMAT_MAP[input_type]
                    context_parts.append(f"{label}:\n```{lang}\n{content}\n```\n")
                else:
                    context_parts.append(f"{input_type.upper()} Content:\n{content}\n")

        parts: list[str] = []
        if output_type in CODE_IMAGE_OUTPUT_INSTRUCTIONS:
            parts.append(CODE_IMAGE_OUTPUT_INSTRUCTIONS[output_type])
        else:
            parts.append(TEXT_OUTPUT_INSTRUCTIONS)

        parts.extend(context_parts)
        parts.append("")
        if chart_description:
            parts.append(f"Chart Description: {chart_description}\n")
        parts.append(f"Task: {prompt}\n")

        return "\n".join(parts)

    @staticmethod
    def format_full_prompt(
        user_prompt: str,
        system_prompt: str | None = None,
        image_paths: list[str] | None = None,
    ) -> str:
        sections: list[str] = [user_prompt, ""]

        if image_paths:
            sections.append("---")
            sections.append("")
            sections.append("**Attached Images:**")
            for image_path in image_paths:
                sections.append(f"- `{Path(image_path).name}`")

        return "\n".join(sections).strip()

    # -- utilities -----------------------------------------------------------

    @staticmethod
    def load_image(image_path: str) -> bytes | None:
        try:
            path = Path(image_path)
            if not path.exists():
                print(f"Warning: Image file not found: {image_path}")
                return None
            return path.read_bytes()
        except Exception as e:
            print(f"Error loading image {image_path}: {e}")
            return None

    @staticmethod
    def encode_image_base64(image_path: str) -> str | None:
        try:
            path = Path(image_path)
            if not path.exists():
                return None
            return base64.b64encode(path.read_bytes()).decode("utf-8")
        except Exception:
            return None

    # -- private helpers -----------------------------------------------------

    def _route_image_generation(
        self,
        prompt: str,
        image_path: str | None,
        *,
        full_prompt: str,
    ) -> dict[str, Any]:
        try:
            img_resp = self.model.generate_image(
                prompt, source_image=image_path,
            )

            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                f.write(img_resp.image_data)
                output_path = f.name

            metadata: dict[str, Any] = {
                "full_prompt": full_prompt,
                "image_generation_used": True,
                "output_image_path": output_path,
            }
            if img_resp.usage:
                metadata |= {
                    "input_tokens": img_resp.usage.input_tokens,
                    "output_tokens": img_resp.usage.output_tokens,
                    "total_tokens": img_resp.usage.total_tokens,
                }

            return {
                "response": "[IMAGE_OUTPUT]",
                "raw_response": img_resp.raw,
                "metadata": metadata,
            }

        except Exception as e:
            print(f"Error generating image: {e}")
            return {
                "response": f"Error generating image: {e}",
                "raw_response": None,
                "metadata": {
                    "full_prompt": full_prompt,
                    "error": str(e),
                    "image_generation_attempted": True,
                    "image_generation_failed": True,
                },
            }
