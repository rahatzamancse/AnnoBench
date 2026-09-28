"""
LLM Runner -- domain-specific orchestrator for AnnoBench tasks.

Owns an :class:`~annobench.models.LLMModel` instance and handles all
prompt formatting, output-format routing, and metadata assembly.
"""

import logging
import tempfile
from pathlib import Path
from typing import Any, Self

from annobench.models import LLMModel, ModelFactory

logger = logging.getLogger(__name__)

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

CODE_RASTER_OUTPUT_INSTRUCTIONS: dict[str, str] = {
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
I will provide you with a visualization chart raster, and possibly some code. Your task is to modify the raster according to the task instructions.
You must only return the modified raster as your response. Do not include any text in your response.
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
    def supports_raster_generation(self) -> bool:
        return self.model.supports_raster_generation

    # -- public API ----------------------------------------------------------

    def is_available(self) -> bool:
        return self.model.is_available()

    def generate(
        self,
        prompt: str,
        raster_path: str | None = None,
        text_inputs: list[dict[str, Any]] | None = None,
        system_prompt: str | None = None,
        output_type: str | None = None,
        chart_description: str | None = None,
    ) -> dict[str, Any]:
        """Run a benchmark task through the underlying model.

        Handles prompt formatting, text-vs-raster routing, and metadata
        assembly so that :class:`LLMModel` implementations stay generic.
        """
        augmented_prompt = self.format_prompt_with_instructions(
            prompt, text_inputs, output_type, chart_description,
        )
        full_prompt = self.format_full_prompt(
            user_prompt=augmented_prompt,
            system_prompt=system_prompt,
            raster_paths=[raster_path] if raster_path else None,
        )

        if self.supports_raster_generation and output_type == "raster":
            return self._route_raster_generation(
                augmented_prompt,
                raster_path,
                full_prompt=full_prompt,
            )

        raster_paths: list[str] | None = [raster_path] if raster_path else None
        model_resp = self.model.generate_text(
            augmented_prompt,
            raster_paths=raster_paths,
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
            "supports_raster_generation", "supports_thinking",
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
            "supports_raster_generation": self.supports_raster_generation,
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
        if output_type in CODE_RASTER_OUTPUT_INSTRUCTIONS:
            parts.append(CODE_RASTER_OUTPUT_INSTRUCTIONS[output_type])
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
        raster_paths: list[str] | None = None,
    ) -> str:
        sections: list[str] = [user_prompt, ""]

        if raster_paths:
            sections.append("---")
            sections.append("")
            sections.append("**Attached Rasters:**")
            for rp in raster_paths:
                sections.append(f"- `{Path(rp).name}`")

        return "\n".join(sections).strip() + "\n"

    # -- private helpers -----------------------------------------------------

    def _route_raster_generation(
        self,
        prompt: str,
        raster_path: str | None,
        *,
        full_prompt: str,
    ) -> dict[str, Any]:
        try:
            img_resp = self.model.generate_raster(
                prompt, source_raster_path=raster_path,
            )

            with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
                f.write(img_resp.raster_data)
                output_path = f.name

            metadata: dict[str, Any] = {
                "full_prompt": full_prompt,
                "raster_generation_used": True,
                "output_raster_path": output_path,
            }
            if img_resp.usage:
                metadata |= {
                    "input_tokens": img_resp.usage.input_tokens,
                    "output_tokens": img_resp.usage.output_tokens,
                    "total_tokens": img_resp.usage.total_tokens,
                }

            return {
                "response": "[RASTER_OUTPUT]",
                "raw_response": img_resp.raw,
                "metadata": metadata,
            }

        except Exception as e:
            logger.error("Error generating raster: %s", e)
            return {
                "response": f"Error generating raster: {e}",
                "raw_response": None,
                "metadata": {
                    "full_prompt": full_prompt,
                    "error": str(e),
                    "raster_generation_attempted": True,
                    "raster_generation_failed": True,
                },
            }
