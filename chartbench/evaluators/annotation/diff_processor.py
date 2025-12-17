"""
Diff processor for computing differences between original and annotated charts.
Supports pixel-level diff for images and structural diff for SVG/specs.
"""

import base64
import re
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from xml.etree import ElementTree as ET

import cv2
import numpy as np
from deepdiff import DeepDiff
from PIL import Image


def sanitize_for_json(obj: Any) -> Any:
    """
    Recursively convert numpy types to Python native types for JSON serialization.
    
    Args:
        obj: Object to sanitize
        
    Returns:
        Object with numpy types converted to Python native types
    """
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, (np.integer, np.int64, np.int32)):
        return int(obj)
    elif isinstance(obj, (np.floating, np.float64, np.float32)):
        return float(obj)
    elif isinstance(obj, np.bool_):
        return bool(obj)
    elif isinstance(obj, dict):
        return {k: sanitize_for_json(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [sanitize_for_json(item) for item in obj]
    else:
        return obj


@dataclass
class ProcessingStep:
    """A single step in the annotation processing pipeline."""
    name: str  # Step name (e.g., "pixel_diff", "contour_detection")
    description: str  # Human-readable description
    status: str  # "success", "warning", "error"
    data: Dict[str, Any] = field(default_factory=dict)  # Step-specific data
    images: Dict[str, str] = field(default_factory=dict)  # Base64 encoded images
    duration_ms: Optional[float] = None
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "name": self.name,
            "description": self.description,
            "status": self.status,
            "data": sanitize_for_json(self.data),
            "images": self.images,
            "duration_ms": float(self.duration_ms) if self.duration_ms is not None else None,
        }


@dataclass
class DiffResult:
    """Result of visual diff computation."""
    diff_image: Optional[np.ndarray]  # The diff image array
    diff_image_path: Optional[str]  # Path if saved to disk
    added_mask: Optional[np.ndarray]  # Binary mask of added regions
    modification_score: float  # 0-1, how much of the original was modified
    added_regions: List[Dict[str, Any]]  # List of detected added regions with bounds
    metadata: Dict[str, Any] = field(default_factory=dict)
    processing_steps: List[ProcessingStep] = field(default_factory=list)  # Intermediate steps


@dataclass
class StructuralDiffElement:
    """Represents a single added/modified element in structural diff."""
    element_type: str  # e.g., "layer", "mark", "text", "rect"
    path: str  # JSON path or XPath to the element
    content: Any  # The actual content of the element
    position: Optional[Dict[str, float]] = None  # Estimated position if available
    bounds: Optional[Dict[str, Tuple[float, float]]] = None  # Bounding box


@dataclass
class StructuralDiff:
    """Result of structural diff computation."""
    added_elements: List[StructuralDiffElement]
    modified_elements: List[StructuralDiffElement]
    removed_elements: List[StructuralDiffElement]
    preservation_score: float  # 0-1, how well original was preserved
    metadata: Dict[str, Any] = field(default_factory=dict)
    processing_steps: List[ProcessingStep] = field(default_factory=list)  # Intermediate steps


class DiffProcessor:
    """
    Compute differences between original and annotated charts.
    Supports multiple formats: images, SVG, Vega-Lite, Vega specs.
    """
    
    def __init__(self, config: Optional[Dict[str, Any]] = None):
        """
        Initialize DiffProcessor.
        
        Args:
            config: Optional configuration dict with:
                - diff_threshold: Pixel difference threshold (default: 30)
                - noise_filter_size: Minimum region size to consider (default: 50)
                - morph_kernel_size: Morphological operation kernel size (default: 3)
                - capture_steps: Whether to capture intermediate processing steps (default: True)
        """
        self.config = config or {}
        self.diff_threshold = self.config.get("diff_threshold", 30)
        self.noise_filter_size = self.config.get("noise_filter_size", 50)
        self.morph_kernel_size = self.config.get("morph_kernel_size", 3)
        self.capture_steps = self.config.get("capture_steps", True)
    
    @staticmethod
    def _encode_image_base64(image: np.ndarray, format: str = "PNG") -> str:
        """Encode a numpy image array to base64 string."""
        if image is None:
            return ""
        # Convert BGR to RGB if needed
        if len(image.shape) == 3 and image.shape[2] == 3:
            image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        elif len(image.shape) == 2:
            # Grayscale
            image_rgb = cv2.cvtColor(image, cv2.COLOR_GRAY2RGB)
        else:
            image_rgb = image
        
        pil_image = Image.fromarray(image_rgb)
        buffer = BytesIO()
        pil_image.save(buffer, format=format)
        return base64.b64encode(buffer.getvalue()).decode("utf-8")
    
    def pixel_diff(
        self, 
        original_path: str, 
        annotated_path: str,
        output_path: Optional[str] = None
    ) -> DiffResult:
        """
        Compute pixel-level difference between two images.
        
        Args:
            original_path: Path to original chart image
            annotated_path: Path to annotated chart image
            output_path: Optional path to save diff image
            
        Returns:
            DiffResult with diff image and detected regions
        """
        # Load images
        original = cv2.imread(original_path)
        annotated = cv2.imread(annotated_path)
        
        if original is None:
            raise ValueError(f"Could not load original image: {original_path}")
        if annotated is None:
            raise ValueError(f"Could not load annotated image: {annotated_path}")
        
        # Resize if dimensions don't match
        if original.shape != annotated.shape:
            annotated = cv2.resize(annotated, (original.shape[1], original.shape[0]))
        
        # Convert to grayscale for diff computation
        original_gray = cv2.cvtColor(original, cv2.COLOR_BGR2GRAY)
        annotated_gray = cv2.cvtColor(annotated, cv2.COLOR_BGR2GRAY)
        
        # Compute absolute difference
        diff = cv2.absdiff(annotated_gray, original_gray)
        
        # Apply threshold to get binary mask of changes
        _, added_mask = cv2.threshold(diff, self.diff_threshold, 255, cv2.THRESH_BINARY)
        
        # Apply morphological operations to reduce noise
        kernel = np.ones((self.morph_kernel_size, self.morph_kernel_size), np.uint8)
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_OPEN, kernel)
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_CLOSE, kernel)
        
        # Find contours of added regions
        contours, _ = cv2.findContours(added_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        # Filter small contours and extract regions
        added_regions = []
        height, width = original.shape[:2]
        
        for contour in contours:
            area = cv2.contourArea(contour)
            if area >= self.noise_filter_size:
                x, y, w, h = cv2.boundingRect(contour)
                # Normalize coordinates
                added_regions.append({
                    "bounds": {
                        "x": (x / width, (x + w) / width),
                        "y": (y / height, (y + h) / height),
                    },
                    "area": area,
                    "pixel_bounds": {"x": x, "y": y, "width": w, "height": h},
                })
        
        # Create colored diff image for visualization
        diff_colored = np.zeros_like(annotated)
        diff_colored[added_mask > 0] = annotated[added_mask > 0]
        
        # Calculate modification score
        total_pixels = height * width
        changed_pixels = np.sum(added_mask > 0)
        modification_score = changed_pixels / total_pixels if total_pixels > 0 else 0
        
        # Save diff image if output path provided
        saved_path = None
        if output_path:
            cv2.imwrite(output_path, diff_colored)
            saved_path = output_path
        
        return DiffResult(
            diff_image=diff_colored,
            diff_image_path=saved_path,
            added_mask=added_mask,
            modification_score=modification_score,
            added_regions=added_regions,
            metadata={
                "original_shape": original.shape,
                "annotated_shape": annotated.shape,
                "num_contours": len(contours),
                "filtered_regions": len(added_regions),
            }
        )
    
    def pixel_diff_from_arrays(
        self, 
        original: np.ndarray, 
        annotated: np.ndarray
    ) -> DiffResult:
        """
        Compute pixel-level difference between two image arrays.
        
        Args:
            original: Original chart image as numpy array
            annotated: Annotated chart image as numpy array
            
        Returns:
            DiffResult with diff image and detected regions
        """
        import time
        processing_steps = []
        
        # Step 1: Image preprocessing
        step_start = time.time()
        resized = False
        if original.shape != annotated.shape:
            annotated = cv2.resize(annotated, (original.shape[1], original.shape[0]))
            resized = True
        
        # Convert to grayscale if needed
        if len(original.shape) == 3:
            original_gray = cv2.cvtColor(original, cv2.COLOR_BGR2GRAY)
        else:
            original_gray = original
            
        if len(annotated.shape) == 3:
            annotated_gray = cv2.cvtColor(annotated, cv2.COLOR_BGR2GRAY)
        else:
            annotated_gray = annotated
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="image_preprocessing",
                description="Convert images to grayscale and resize if needed",
                status="success",
                data={
                    "original_shape": list(original.shape),
                    "annotated_shape": list(annotated.shape),
                    "resized": resized,
                },
                images={
                    "original": self._encode_image_base64(original),
                    "annotated": self._encode_image_base64(annotated),
                    "original_gray": self._encode_image_base64(original_gray),
                    "annotated_gray": self._encode_image_base64(annotated_gray),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 2: Compute absolute difference
        step_start = time.time()
        diff = cv2.absdiff(annotated_gray, original_gray)
        
        if self.capture_steps:
            # Create a colorized diff for visualization
            diff_colorized = cv2.applyColorMap(diff, cv2.COLORMAP_JET)
            processing_steps.append(ProcessingStep(
                name="pixel_difference",
                description="Compute absolute pixel difference between images",
                status="success",
                data={
                    "max_diff": int(np.max(diff)),
                    "mean_diff": float(np.mean(diff.astype(np.float64))),
                    "threshold": self.diff_threshold,
                },
                images={
                    "raw_diff": self._encode_image_base64(diff),
                    "diff_heatmap": self._encode_image_base64(diff_colorized),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 3: Apply threshold
        step_start = time.time()
        _, added_mask = cv2.threshold(diff, self.diff_threshold, 255, cv2.THRESH_BINARY)
        pre_morph_mask = added_mask.copy()
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="thresholding",
                description=f"Apply binary threshold (value={self.diff_threshold}) to isolate significant changes",
                status="success",
                data={
                    "threshold_value": self.diff_threshold,
                    "pixels_above_threshold": int(np.sum(added_mask > 0)),
                },
                images={
                    "binary_mask": self._encode_image_base64(added_mask),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 4: Morphological operations
        step_start = time.time()
        kernel = np.ones((self.morph_kernel_size, self.morph_kernel_size), np.uint8)
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_OPEN, kernel)
        post_open_mask = added_mask.copy()
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_CLOSE, kernel)
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="morphological_operations",
                description=f"Apply morphological open/close operations (kernel={self.morph_kernel_size}x{self.morph_kernel_size}) to reduce noise",
                status="success",
                data={
                    "kernel_size": self.morph_kernel_size,
                    "pixels_before": int(np.sum(pre_morph_mask > 0)),
                    "pixels_after_open": int(np.sum(post_open_mask > 0)),
                    "pixels_after_close": int(np.sum(added_mask > 0)),
                },
                images={
                    "after_opening": self._encode_image_base64(post_open_mask),
                    "final_mask": self._encode_image_base64(added_mask),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 5: Find contours
        step_start = time.time()
        contours, _ = cv2.findContours(added_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        # Extract regions
        added_regions = []
        height, width = original.shape[:2]
        
        # Create visualization with contours
        contour_vis = annotated.copy() if len(annotated.shape) == 3 else cv2.cvtColor(annotated, cv2.COLOR_GRAY2BGR)
        
        for i, contour in enumerate(contours):
            area = cv2.contourArea(contour)
            if area >= self.noise_filter_size:
                x, y, w, h = cv2.boundingRect(contour)
                added_regions.append({
                    "bounds": {
                        "x": (x / width, (x + w) / width),
                        "y": (y / height, (y + h) / height),
                    },
                    "area": area,
                    "pixel_bounds": {"x": x, "y": y, "width": w, "height": h},
                    "contour_index": i,
                })
                # Draw on visualization
                cv2.drawContours(contour_vis, [contour], -1, (0, 255, 0), 2)
                cv2.rectangle(contour_vis, (x, y), (x + w, y + h), (255, 0, 0), 2)
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="contour_detection",
                description=f"Find contours and filter by minimum area ({self.noise_filter_size}px)",
                status="success",
                data={
                    "total_contours_found": len(contours),
                    "contours_after_filter": len(added_regions),
                    "min_area_threshold": self.noise_filter_size,
                    "regions": added_regions,
                },
                images={
                    "contours_visualization": self._encode_image_base64(contour_vis),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 6: Create final diff image
        step_start = time.time()
        if len(annotated.shape) == 3:
            diff_colored = np.zeros_like(annotated)
            diff_colored[added_mask > 0] = annotated[added_mask > 0]
        else:
            diff_colored = added_mask
        
        # Create side-by-side comparison
        if len(original.shape) == 3:
            comparison = np.hstack([original, annotated, diff_colored])
        else:
            comparison = np.hstack([
                cv2.cvtColor(original, cv2.COLOR_GRAY2BGR),
                cv2.cvtColor(annotated, cv2.COLOR_GRAY2BGR),
                cv2.cvtColor(diff_colored, cv2.COLOR_GRAY2BGR) if len(diff_colored.shape) == 2 else diff_colored
            ])
        
        # Calculate modification score
        total_pixels = height * width
        changed_pixels = np.sum(added_mask > 0)
        modification_score = changed_pixels / total_pixels if total_pixels > 0 else 0
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="diff_visualization",
                description="Generate final diff visualization showing only changed regions",
                status="success",
                data={
                    "modification_score": modification_score,
                    "changed_pixels": int(changed_pixels),
                    "total_pixels": total_pixels,
                    "change_percentage": f"{modification_score * 100:.2f}%",
                },
                images={
                    "diff_colored": self._encode_image_base64(diff_colored),
                    "side_by_side": self._encode_image_base64(comparison),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        return DiffResult(
            diff_image=diff_colored,
            diff_image_path=None,
            added_mask=added_mask,
            modification_score=modification_score,
            added_regions=added_regions,
            metadata={
                "original_shape": list(original.shape),
                "num_regions": len(added_regions),
            },
            processing_steps=processing_steps,
        )
    
    def structural_diff_svg(
        self, 
        original_svg: str, 
        annotated_svg: str
    ) -> StructuralDiff:
        """
        Compare SVG DOM trees to find added elements.
        
        Args:
            original_svg: Original SVG content as string
            annotated_svg: Annotated SVG content as string
            
        Returns:
            StructuralDiff with lists of added/modified/removed elements
        """
        # Parse SVG content
        original_root = ET.fromstring(original_svg)
        annotated_root = ET.fromstring(annotated_svg)
        
        # Get all elements with their paths
        original_elements = self._extract_svg_elements(original_root)
        annotated_elements = self._extract_svg_elements(annotated_root)
        
        # Find differences
        original_signatures = {self._element_signature(e): e for e in original_elements}
        annotated_signatures = {self._element_signature(e): e for e in annotated_elements}
        
        added_elements = []
        modified_elements = []
        removed_elements = []
        
        # Find added elements
        for sig, elem in annotated_signatures.items():
            if sig not in original_signatures:
                added_elements.append(self._create_structural_element(elem, "added"))
        
        # Find removed elements
        for sig, elem in original_signatures.items():
            if sig not in annotated_signatures:
                removed_elements.append(self._create_structural_element(elem, "removed"))
        
        # Calculate preservation score
        original_count = len(original_elements)
        removed_count = len(removed_elements)
        preservation_score = 1.0 - (removed_count / original_count) if original_count > 0 else 1.0
        
        return StructuralDiff(
            added_elements=added_elements,
            modified_elements=modified_elements,
            removed_elements=removed_elements,
            preservation_score=preservation_score,
            metadata={
                "original_element_count": original_count,
                "annotated_element_count": len(annotated_elements),
                "added_count": len(added_elements),
                "removed_count": removed_count,
            }
        )
    
    def structural_diff_spec(
        self, 
        original_spec: Dict[str, Any], 
        annotated_spec: Dict[str, Any],
        spec_type: str = "vegalite"
    ) -> StructuralDiff:
        """
        Compare Vega/Vega-Lite specs to find added layers/marks.
        
        Args:
            original_spec: Original spec as dictionary
            annotated_spec: Annotated spec as dictionary
            spec_type: Type of spec ("vegalite" or "vega")
            
        Returns:
            StructuralDiff with lists of added/modified/removed elements
        """
        import time
        processing_steps = []
        
        # Step 1: Spec parsing
        step_start = time.time()
        original_layers = original_spec.get("layer", [])
        annotated_layers = annotated_spec.get("layer", [])
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="spec_parsing",
                description=f"Parse {spec_type} specifications and identify layers",
                status="success",
                data={
                    "spec_type": spec_type,
                    "original_layers_count": len(original_layers),
                    "annotated_layers_count": len(annotated_layers),
                    "original_has_layer": "layer" in original_spec,
                    "annotated_has_layer": "layer" in annotated_spec,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 2: Deep diff computation
        step_start = time.time()
        diff = DeepDiff(original_spec, annotated_spec, ignore_order=True)
        
        if self.capture_steps:
            # Serialize diff for display (limited to prevent huge payloads)
            diff_summary = {}
            for key in ["dictionary_item_added", "dictionary_item_removed", "iterable_item_added", 
                       "iterable_item_removed", "values_changed"]:
                if key in diff:
                    items = diff[key]
                    if isinstance(items, dict):
                        diff_summary[key] = list(items.keys())[:10]  # Limit to 10 items
                    else:
                        diff_summary[key] = list(items)[:10]
            
            processing_steps.append(ProcessingStep(
                name="deep_diff",
                description="Compute structural differences between original and annotated specs",
                status="success",
                data={
                    "diff_categories": list(diff.keys()),
                    "diff_summary": diff_summary,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 3: Extract added elements
        step_start = time.time()
        added_elements = []
        modified_elements = []
        removed_elements = []
        
        # Process added items
        if "dictionary_item_added" in diff:
            for path in diff["dictionary_item_added"]:
                value = self._get_value_at_path(annotated_spec, path)
                added_elements.append(StructuralDiffElement(
                    element_type=self._infer_element_type(path, value, spec_type),
                    path=path,
                    content=value,
                    position=self._extract_position_from_spec(value),
                ))
        
        if "iterable_item_added" in diff:
            for path, value in diff["iterable_item_added"].items():
                added_elements.append(StructuralDiffElement(
                    element_type=self._infer_element_type(path, value, spec_type),
                    path=path,
                    content=value,
                    position=self._extract_position_from_spec(value),
                ))
        
        if self.capture_steps:
            added_elements_data = [
                {
                    "type": e.element_type,
                    "path": e.path,
                    "position": e.position,
                    "content_preview": str(e.content)[:200] if e.content else None,
                }
                for e in added_elements
            ]
            processing_steps.append(ProcessingStep(
                name="extract_additions",
                description="Identify elements added in the annotated spec",
                status="success" if added_elements else "warning",
                data={
                    "added_count": len(added_elements),
                    "added_elements": added_elements_data,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 4: Extract removed elements
        step_start = time.time()
        if "dictionary_item_removed" in diff:
            for path in diff["dictionary_item_removed"]:
                value = self._get_value_at_path(original_spec, path)
                removed_elements.append(StructuralDiffElement(
                    element_type=self._infer_element_type(path, value, spec_type),
                    path=path,
                    content=value,
                ))
        
        if "iterable_item_removed" in diff:
            for path, value in diff["iterable_item_removed"].items():
                removed_elements.append(StructuralDiffElement(
                    element_type=self._infer_element_type(path, value, spec_type),
                    path=path,
                    content=value,
                ))
        
        if self.capture_steps:
            removed_elements_data = [
                {"type": e.element_type, "path": e.path}
                for e in removed_elements
            ]
            processing_steps.append(ProcessingStep(
                name="extract_removals",
                description="Identify elements removed from the original spec",
                status="warning" if removed_elements else "success",
                data={
                    "removed_count": len(removed_elements),
                    "removed_elements": removed_elements_data,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 5: Extract modified elements
        step_start = time.time()
        if "values_changed" in diff:
            for path, change in diff["values_changed"].items():
                modified_elements.append(StructuralDiffElement(
                    element_type=self._infer_element_type(path, change, spec_type),
                    path=path,
                    content={"old": change.get("old_value"), "new": change.get("new_value")},
                ))
        
        if self.capture_steps:
            modified_elements_data = [
                {
                    "type": e.element_type,
                    "path": e.path,
                    "old_value": str(e.content.get("old", ""))[:100] if isinstance(e.content, dict) else "",
                    "new_value": str(e.content.get("new", ""))[:100] if isinstance(e.content, dict) else "",
                }
                for e in modified_elements
            ]
            processing_steps.append(ProcessingStep(
                name="extract_modifications",
                description="Identify elements modified in the annotated spec",
                status="success",
                data={
                    "modified_count": len(modified_elements),
                    "modified_elements": modified_elements_data,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        # Step 6: Calculate preservation score
        step_start = time.time()
        core_paths = self._get_core_spec_paths(spec_type)
        core_modifications = sum(
            1 for e in removed_elements + modified_elements
            if any(core in e.path for core in core_paths)
        )
        preservation_score = 1.0 - min(core_modifications * 0.2, 1.0)
        
        if self.capture_steps:
            processing_steps.append(ProcessingStep(
                name="preservation_analysis",
                description="Analyze how well the original chart structure was preserved",
                status="success" if preservation_score >= 0.8 else ("warning" if preservation_score >= 0.5 else "error"),
                data={
                    "core_paths_checked": core_paths,
                    "core_modifications": core_modifications,
                    "preservation_score": preservation_score,
                    "interpretation": (
                        "Excellent preservation" if preservation_score >= 0.9 else
                        "Good preservation" if preservation_score >= 0.7 else
                        "Some core elements modified" if preservation_score >= 0.5 else
                        "Significant modifications to original"
                    ),
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
        
        return StructuralDiff(
            added_elements=added_elements,
            modified_elements=modified_elements,
            removed_elements=removed_elements,
            preservation_score=preservation_score,
            metadata={
                "diff_summary": {
                    "added": len(added_elements),
                    "modified": len(modified_elements),
                    "removed": len(removed_elements),
                },
                "spec_type": spec_type,
            },
            processing_steps=processing_steps,
        )
    
    def detect_unwanted_modifications(
        self, 
        original: Any, 
        annotated: Any,
        format_type: str = "auto"
    ) -> List[Dict[str, Any]]:
        """
        Detect if LLM made unwanted changes to the original chart.
        
        Args:
            original: Original content (image path, SVG string, or spec dict)
            annotated: Annotated content
            format_type: "image", "svg", "spec", or "auto"
            
        Returns:
            List of detected modifications with severity scores
        """
        modifications = []
        
        if format_type == "auto":
            format_type = self._detect_format_type(original)
        
        if format_type == "image":
            diff_result = self.pixel_diff(original, annotated)
            
            # High modification score indicates unwanted changes
            if diff_result.modification_score > 0.3:
                modifications.append({
                    "type": "excessive_pixel_changes",
                    "severity": min(diff_result.modification_score * 2, 1.0),
                    "description": f"Large portion of image modified: {diff_result.modification_score:.1%}",
                })
        
        elif format_type == "svg":
            struct_diff = self.structural_diff_svg(original, annotated)
            
            if struct_diff.removed_elements:
                modifications.append({
                    "type": "elements_removed",
                    "severity": len(struct_diff.removed_elements) * 0.2,
                    "description": f"Removed {len(struct_diff.removed_elements)} elements from original",
                    "elements": [e.path for e in struct_diff.removed_elements],
                })
        
        elif format_type == "spec":
            struct_diff = self.structural_diff_spec(original, annotated)
            
            if struct_diff.removed_elements:
                modifications.append({
                    "type": "spec_elements_removed",
                    "severity": len(struct_diff.removed_elements) * 0.2,
                    "description": f"Removed {len(struct_diff.removed_elements)} spec elements",
                    "elements": [e.path for e in struct_diff.removed_elements],
                })
            
            if struct_diff.modified_elements:
                # Check if core elements were modified
                core_mods = [
                    e for e in struct_diff.modified_elements
                    if any(core in e.path for core in ["data", "encoding", "mark"])
                ]
                if core_mods:
                    modifications.append({
                        "type": "core_spec_modified",
                        "severity": len(core_mods) * 0.3,
                        "description": f"Modified {len(core_mods)} core spec elements",
                        "elements": [e.path for e in core_mods],
                    })
        
        return modifications
    
    def _extract_svg_elements(self, root: ET.Element, path: str = "") -> List[Dict[str, Any]]:
        """Extract all elements from SVG with their paths."""
        elements = []
        
        # Skip namespace in tag
        tag = root.tag.split("}")[-1] if "}" in root.tag else root.tag
        current_path = f"{path}/{tag}" if path else tag
        
        # Add this element
        elements.append({
            "tag": tag,
            "path": current_path,
            "attrib": dict(root.attrib),
            "text": root.text.strip() if root.text and root.text.strip() else None,
        })
        
        # Recurse to children
        for i, child in enumerate(root):
            child_path = f"{current_path}[{i}]"
            elements.extend(self._extract_svg_elements(child, child_path))
        
        return elements
    
    def _element_signature(self, elem: Dict[str, Any]) -> str:
        """Create a signature for an SVG element for comparison."""
        # Create signature from tag, key attributes, and text
        sig_parts = [elem["tag"]]
        
        # Include important attributes
        for attr in ["id", "class", "d", "x", "y", "width", "height", "transform"]:
            if attr in elem["attrib"]:
                sig_parts.append(f"{attr}={elem['attrib'][attr]}")
        
        if elem["text"]:
            sig_parts.append(f"text={elem['text']}")
        
        return "|".join(sig_parts)
    
    def _create_structural_element(
        self, 
        elem: Dict[str, Any], 
        change_type: str
    ) -> StructuralDiffElement:
        """Create a StructuralDiffElement from an SVG element dict."""
        position = None
        bounds = None
        
        # Try to extract position from attributes
        attrib = elem.get("attrib", {})
        if "x" in attrib and "y" in attrib:
            try:
                position = {
                    "x": float(attrib["x"]),
                    "y": float(attrib["y"]),
                }
            except ValueError:
                pass
        
        if all(k in attrib for k in ["x", "y", "width", "height"]):
            try:
                x = float(attrib["x"])
                y = float(attrib["y"])
                w = float(attrib["width"])
                h = float(attrib["height"])
                bounds = {
                    "x": (x, x + w),
                    "y": (y, y + h),
                }
            except ValueError:
                pass
        
        return StructuralDiffElement(
            element_type=elem["tag"],
            path=elem["path"],
            content=elem,
            position=position,
            bounds=bounds,
        )
    
    def _get_value_at_path(self, obj: Dict[str, Any], path: str) -> Any:
        """Get value at a DeepDiff-style path."""
        # Parse path like "root['layer'][0]['mark']"
        path = path.replace("root", "")
        
        current = obj
        # Match patterns like ['key'] or [0]
        for match in re.finditer(r"\['([^']+)'\]|\[(\d+)\]", path):
            key = match.group(1)
            index = match.group(2)
            
            try:
                if key is not None:
                    current = current[key]
                elif index is not None:
                    current = current[int(index)]
            except (KeyError, IndexError, TypeError):
                return None
        
        return current
    
    def _infer_element_type(
        self, 
        path: str, 
        value: Any, 
        spec_type: str
    ) -> str:
        """Infer the type of element from its path and value."""
        path_lower = path.lower()
        
        if "layer" in path_lower:
            return "layer"
        elif "mark" in path_lower:
            if isinstance(value, dict):
                return value.get("type", "mark")
            return "mark"
        elif "encoding" in path_lower:
            return "encoding"
        elif "data" in path_lower:
            return "data"
        elif "title" in path_lower:
            return "title"
        elif "annotation" in path_lower:
            return "annotation"
        
        # Check value for clues
        if isinstance(value, dict):
            if "mark" in value:
                return "layer"
            if "type" in value:
                return value["type"]
        
        return "unknown"
    
    def _extract_position_from_spec(self, value: Any) -> Optional[Dict[str, float]]:
        """Extract position information from a spec element."""
        if not isinstance(value, dict):
            return None
        
        position = {}
        
        # Check for explicit x/y
        if "x" in value:
            if isinstance(value["x"], (int, float)):
                position["x"] = float(value["x"])
        if "y" in value:
            if isinstance(value["y"], (int, float)):
                position["y"] = float(value["y"])
        
        # Check encoding for position
        encoding = value.get("encoding", {})
        if "x" in encoding and "value" in encoding["x"]:
            position["x"] = float(encoding["x"]["value"])
        if "y" in encoding and "value" in encoding["y"]:
            position["y"] = float(encoding["y"]["value"])
        
        return position if position else None
    
    def _get_core_spec_paths(self, spec_type: str) -> List[str]:
        """Get paths to core spec elements that should be preserved."""
        if spec_type == "vegalite":
            return ["data", "mark", "encoding", "width", "height"]
        elif spec_type == "vega":
            return ["data", "marks", "scales", "axes", "width", "height"]
        return []
    
    def _detect_format_type(self, content: Any) -> str:
        """Detect the format type of content."""
        if isinstance(content, str):
            if Path(content).exists():
                suffix = Path(content).suffix.lower()
                if suffix in [".png", ".jpg", ".jpeg", ".gif", ".webp"]:
                    return "image"
                elif suffix == ".svg":
                    return "svg"
                elif suffix == ".json":
                    return "spec"
            elif content.strip().startswith("<"):
                return "svg"
            elif content.strip().startswith("{"):
                return "spec"
        elif isinstance(content, dict):
            return "spec"
        elif isinstance(content, np.ndarray):
            return "image"
        
        return "unknown"

