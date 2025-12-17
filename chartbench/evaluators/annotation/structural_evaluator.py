"""
Structural annotation evaluator for code/spec/SVG outputs.
Uses diff-based extraction to identify and verify annotations.
"""

import json
import re
import time
from typing import Any, Dict, List, Optional

from ..base_evaluator import EvaluatorFactory
from .base_annotation_evaluator import (
    Annotation,
    AnnotationType,
    BaseAnnotationEvaluator,
    ProcessingStepInfo,
)
from .diff_processor import DiffProcessor, ProcessingStep
from .extractors import (
    D3AnnotationExtractor,
    SVGAnnotationExtractor,
    VegaAnnotationExtractor,
    VegaLiteAnnotationExtractor,
)


class StructuralAnnotationEvaluator(BaseAnnotationEvaluator):
    """
    Evaluator for annotation tasks with code/spec/SVG outputs.
    
    Uses structural diff to identify added annotations and verifies
    them against expected annotation requirements.
    """
    
    def __init__(self, task_config: Dict[str, Any]):
        """
        Initialize structural annotation evaluator.
        
        Args:
            task_config: Task configuration including:
                - output_format: Expected output format (vegalite, vega, svg, d3)
                - expected_annotations: Expected annotation specification
        """
        super().__init__(task_config)
        
        # Get output format from config
        self.output_format = task_config.get("output_format", "auto")
        
        # Initialize diff processor with step capture enabled
        diff_config = dict(self.evaluation_params)
        diff_config["capture_steps"] = True
        self.diff_processor = DiffProcessor(diff_config)
        
        # Initialize extractors
        self.extractors = {
            "vegalite": VegaLiteAnnotationExtractor(),
            "vega": VegaAnnotationExtractor(),
            "svg": SVGAnnotationExtractor(),
            "d3": D3AnnotationExtractor(),
        }
        
        # Processing steps captured during evaluation
        self._processing_steps: List[ProcessingStep] = []
    
    def extract_annotations(self, model_output: Any, original_input: Any) -> List[Annotation]:
        """
        Extract annotations from model output using diff with original.
        
        Args:
            model_output: The model's output (code, spec, or SVG)
            original_input: The original chart input for comparison
            
        Returns:
            List of detected Annotation objects
        """
        # Reset processing steps
        self._processing_steps = []
        
        # Step 1: Detect format
        step_start = time.time()
        output_format = self.output_format
        if output_format == "auto":
            output_format = self._detect_format(model_output)
        
        self._processing_steps.append(ProcessingStep(
            name="format_detection",
            description=f"Detect output format from model response",
            status="success",
            data={
                "configured_format": self.output_format,
                "detected_format": output_format,
                "output_length": len(str(model_output)) if model_output else 0,
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Step 2: Parse content
        step_start = time.time()
        parsed_output = self._parse_content(model_output, output_format)
        parsed_original = self._parse_content(original_input, output_format) if original_input else None
        
        # Create preview of parsed content
        if output_format in ["vegalite", "vega"]:
            output_preview = json.dumps(parsed_output, indent=2)[:500] if parsed_output else ""
            original_preview = json.dumps(parsed_original, indent=2)[:500] if parsed_original else ""
        else:
            output_preview = str(parsed_output)[:500] if parsed_output else ""
            original_preview = str(parsed_original)[:500] if parsed_original else ""
        
        self._processing_steps.append(ProcessingStep(
            name="content_parsing",
            description=f"Parse model output and original content as {output_format}",
            status="success" if parsed_output else "warning",
            data={
                "format": output_format,
                "output_parsed": parsed_output is not None,
                "original_parsed": parsed_original is not None,
                "output_preview": output_preview + "..." if len(output_preview) >= 500 else output_preview,
                "original_preview": original_preview + "..." if len(original_preview) >= 500 else original_preview,
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Step 3: Get appropriate extractor
        step_start = time.time()
        extractor = self.extractors.get(output_format)
        if not extractor:
            extractor = self.extractors["svg"]
            extractor_name = "svg (fallback)"
        else:
            extractor_name = output_format
        
        self._processing_steps.append(ProcessingStep(
            name="extractor_selection",
            description=f"Select annotation extractor for {output_format} format",
            status="success",
            data={
                "selected_extractor": extractor_name,
                "available_extractors": list(self.extractors.keys()),
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Step 4: Extract annotations using diff
        step_start = time.time()
        annotations = extractor.extract(parsed_output, parsed_original)
        
        self._processing_steps.append(ProcessingStep(
            name="annotation_extraction",
            description=f"Extract annotations by comparing original and annotated {output_format}",
            status="success" if annotations else "warning",
            data={
                "annotations_found": len(annotations),
                "annotation_details": [
                    {
                        "type": a.type.value if hasattr(a.type, 'value') else str(a.type),
                        "text_content": a.text_content[:100] if a.text_content else None,
                        "position": a.position,
                        "has_bounds": a.bounds is not None,
                    }
                    for a in annotations[:10]  # Limit to 10 for display
                ],
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        return annotations
    
    def get_processing_steps(self) -> List[ProcessingStepInfo]:
        """Get all processing steps captured during the last evaluation."""
        return [
            ProcessingStepInfo(
                name=s.name,
                description=s.description,
                status=s.status,
                data=s.data,
                images=s.images,
                duration_ms=s.duration_ms,
            )
            for s in self._processing_steps
        ]
    
    def _calculate_preservation_score(self, model_output: Any, original_input: Any) -> float:
        """
        Calculate how well the original chart structure was preserved.
        
        Args:
            model_output: The model's output
            original_input: The original chart input
            
        Returns:
            Score between 0 and 1
        """
        if not original_input:
            return 1.0
        
        output_format = self.output_format
        if output_format == "auto":
            output_format = self._detect_format(model_output)
        
        step_start = time.time()
        try:
            if output_format in ["vegalite", "vega"]:
                # Use structural diff for specs
                original_spec = self._parse_content(original_input, output_format)
                output_spec = self._parse_content(model_output, output_format)
                
                struct_diff = self.diff_processor.structural_diff_spec(
                    original_spec, output_spec, output_format
                )
                
                # Add structural diff steps
                self._processing_steps.extend([
                    ProcessingStep(
                        name=s.name,
                        description=s.description,
                        status=s.status,
                        data=s.data,
                        images=s.images,
                        duration_ms=s.duration_ms,
                    )
                    for s in struct_diff.processing_steps
                ])
                
                return struct_diff.preservation_score
            
            elif output_format == "svg":
                # Use structural diff for SVG
                struct_diff = self.diff_processor.structural_diff_svg(
                    str(original_input), str(model_output)
                )
                
                # Add structural diff steps
                self._processing_steps.extend([
                    ProcessingStep(
                        name=s.name,
                        description=s.description,
                        status=s.status,
                        data=s.data,
                        images=s.images,
                        duration_ms=s.duration_ms,
                    )
                    for s in struct_diff.processing_steps
                ])
                
                return struct_diff.preservation_score
            
            else:
                # For code (D3), use simple line-based comparison
                original_lines = set(str(original_input).strip().split('\n'))
                output_lines = set(str(model_output).strip().split('\n'))
                
                preserved = len(original_lines & output_lines)
                total = len(original_lines)
                preservation_score = preserved / total if total > 0 else 1.0
                
                self._processing_steps.append(ProcessingStep(
                    name="line_comparison",
                    description="Compare original and output code line-by-line for preservation",
                    status="success" if preservation_score > 0.7 else "warning",
                    data={
                        "original_lines": total,
                        "output_lines": len(output_lines),
                        "preserved_lines": preserved,
                        "preservation_score": preservation_score,
                    },
                    duration_ms=(time.time() - step_start) * 1000,
                ))
                
                return preservation_score
                
        except Exception as e:
            self._processing_steps.append(ProcessingStep(
                name="preservation_error",
                description=f"Error calculating preservation score",
                status="error",
                data={
                    "error": str(e),
                    "format": output_format,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
            print(f"Error calculating preservation score: {e}")
            return 0.5  # Return neutral score on error
    
    def _detect_format(self, content: Any) -> str:
        """Detect the format of the content."""
        if isinstance(content, dict):
            # Check for Vega-Lite vs Vega
            if "$schema" in content:
                schema = content["$schema"]
                if "vega-lite" in schema.lower():
                    return "vegalite"
                elif "vega" in schema.lower():
                    return "vega"
            
            # Heuristic: Vega-Lite uses "mark" and "encoding", Vega uses "marks" array
            if "encoding" in content or "mark" in content:
                return "vegalite"
            if "marks" in content and isinstance(content.get("marks"), list):
                return "vega"
            
            return "vegalite"  # Default to Vega-Lite
        
        if isinstance(content, str):
            content_stripped = content.strip()
            
            # Check for JSON
            if content_stripped.startswith("{"):
                try:
                    parsed = json.loads(content_stripped)
                    return self._detect_format(parsed)
                except json.JSONDecodeError:
                    pass
            
            # Check for SVG
            if content_stripped.startswith("<") and ("svg" in content_stripped.lower() or 
                                                      "xmlns" in content_stripped):
                return "svg"
            
            # Check for D3.js patterns
            if "d3." in content or ".append(" in content or ".attr(" in content:
                return "d3"
            
            # Check for Vega-Lite/Vega JSON in string
            if '"$schema"' in content:
                if "vega-lite" in content.lower():
                    return "vegalite"
                return "vega"
        
        return "svg"  # Default fallback
    
    def _parse_content(self, content: Any, format_type: str) -> Any:
        """Parse content into appropriate format."""
        if content is None:
            return None
        
        if format_type in ["vegalite", "vega"]:
            if isinstance(content, dict):
                return content
            if isinstance(content, str):
                # Try to extract JSON from string (might have markdown code blocks)
                content = self._extract_json_from_string(content)
                try:
                    return json.loads(content)
                except json.JSONDecodeError:
                    return {}
        
        elif format_type == "svg":
            if isinstance(content, str):
                # Extract SVG from string (might have markdown code blocks)
                return self._extract_svg_from_string(content)
            return str(content)
        
        elif format_type == "d3":
            if isinstance(content, str):
                # Extract code from string (might have markdown code blocks)
                return self._extract_code_from_string(content)
            return str(content)
        
        return content
    
    def _extract_json_from_string(self, content: str) -> str:
        """Extract JSON from a string that might contain markdown."""
        # Check for code blocks
        json_block = re.search(r'```(?:json|vega-lite|vega)?\s*\n(.*?)\n```', content, re.DOTALL)
        if json_block:
            return json_block.group(1).strip()
        
        # Try to find JSON object directly
        json_match = re.search(r'\{.*\}', content, re.DOTALL)
        if json_match:
            return json_match.group(0)
        
        return content
    
    def _extract_svg_from_string(self, content: str) -> str:
        """Extract SVG from a string that might contain markdown."""
        # Check for code blocks
        svg_block = re.search(r'```(?:xml|svg|html)?\s*\n(.*?)\n```', content, re.DOTALL)
        if svg_block:
            return svg_block.group(1).strip()
        
        # Try to find SVG element directly
        svg_match = re.search(r'<svg.*?</svg>', content, re.DOTALL | re.IGNORECASE)
        if svg_match:
            return svg_match.group(0)
        
        return content
    
    def _extract_code_from_string(self, content: str) -> str:
        """Extract code from a string that might contain markdown."""
        # Check for code blocks
        code_block = re.search(r'```(?:javascript|js|d3)?\s*\n(.*?)\n```', content, re.DOTALL)
        if code_block:
            return code_block.group(1).strip()
        
        return content


# Register this evaluator
EvaluatorFactory.register_evaluator("annotation_structural", StructuralAnnotationEvaluator)

