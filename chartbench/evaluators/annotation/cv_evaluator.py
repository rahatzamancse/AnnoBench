"""
Computer Vision annotation evaluator.
Uses OCR and shape detection on diff images to evaluate annotations.
"""

import base64
import math
import os
import tempfile
import time
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

from ..base_evaluator import EvaluatorFactory
from .base_annotation_evaluator import (
    Annotation,
    AnnotationType,
    BaseAnnotationEvaluator,
    ProcessingStepInfo,
)
from .diff_processor import DiffProcessor, DiffResult, ProcessingStep


class CVAnnotationEvaluator(BaseAnnotationEvaluator):
    """
    Evaluator that uses computer vision to detect and verify annotations.
    
    Pipeline:
    1. Compute pixel diff between original and annotated images
    2. Run OCR on diff regions to detect text annotations
    3. Use shape detection to find arrows, lines, rectangles
    4. Verify detected elements against expected annotations
    """
    
    def __init__(self, task_config: Dict[str, Any]):
        """
        Initialize CV annotation evaluator.
        
        Args:
            task_config: Task configuration
        """
        super().__init__(task_config)
        
        # CV parameters
        self.min_contour_area = self.evaluation_params.get("min_contour_area", 100)
        self.arrow_angle_threshold = self.evaluation_params.get("arrow_angle_threshold", 30)
        self.line_threshold = self.evaluation_params.get("line_threshold", 50)
        
        # Initialize diff processor with step capture enabled
        diff_config = dict(self.evaluation_params)
        diff_config["capture_steps"] = True
        self.diff_processor = DiffProcessor(diff_config)
        
        # OCR engine (lazy loaded)
        self._ocr_reader = None
        
        # Processing steps captured during evaluation
        self._processing_steps: List[ProcessingStep] = []
    
    @staticmethod
    def _encode_image_base64(image: np.ndarray, format: str = "PNG") -> str:
        """Encode a numpy image array to base64 string."""
        if image is None:
            return ""
        if len(image.shape) == 3 and image.shape[2] == 3:
            image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        elif len(image.shape) == 2:
            image_rgb = cv2.cvtColor(image, cv2.COLOR_GRAY2RGB)
        else:
            image_rgb = image
        
        pil_image = Image.fromarray(image_rgb)
        buffer = BytesIO()
        pil_image.save(buffer, format=format)
        return base64.b64encode(buffer.getvalue()).decode("utf-8")
    
    @property
    def ocr_reader(self):
        """Lazy load EasyOCR reader."""
        if self._ocr_reader is None:
            try:
                import easyocr
                self._ocr_reader = easyocr.Reader(['en'], gpu=False)
            except ImportError:
                print("Warning: easyocr not installed. OCR features disabled.")
                self._ocr_reader = False
        return self._ocr_reader
    
    def extract_annotations(self, model_output: Any, original_input: Any) -> List[Annotation]:
        """
        Extract annotations using computer vision on diff image.
        
        Args:
            model_output: Path to annotated image
            original_input: Path to original image
            
        Returns:
            List of detected Annotation objects
        """
        # Reset processing steps
        self._processing_steps = []
        
        # Step 1: Load images
        step_start = time.time()
        annotated_path = self._get_image_path(model_output)
        original_path = self._get_image_path(original_input)
        
        if not annotated_path or not original_path:
            self._processing_steps.append(ProcessingStep(
                name="image_loading",
                description="Load original and annotated images",
                status="error",
                data={
                    "error": "Could not resolve image paths",
                    "annotated_path": annotated_path,
                    "original_path": original_path,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
            return []
        
        original = cv2.imread(original_path)
        annotated = cv2.imread(annotated_path)
        
        if original is None or annotated is None:
            self._processing_steps.append(ProcessingStep(
                name="image_loading",
                description="Load original and annotated images",
                status="error",
                data={
                    "error": "Could not read one or both images",
                    "original_loaded": original is not None,
                    "annotated_loaded": annotated is not None,
                },
                duration_ms=(time.time() - step_start) * 1000,
            ))
            return []
        
        self._processing_steps.append(ProcessingStep(
            name="image_loading",
            description="Load original and annotated images from disk",
            status="success",
            data={
                "original_path": original_path,
                "annotated_path": annotated_path,
                "original_shape": list(original.shape),
                "annotated_shape": list(annotated.shape),
            },
            images={
                "original": self._encode_image_base64(original),
                "annotated": self._encode_image_base64(annotated),
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Step 2: Compute diff
        step_start = time.time()
        diff_result = self.diff_processor.pixel_diff_from_arrays(original, annotated)
        
        # Add diff processor's steps to our steps
        self._processing_steps.extend(diff_result.processing_steps)
        
        # Get image dimensions for normalization
        height, width = annotated.shape[:2]
        
        annotations = []
        
        # Step 3: Detect text annotations using OCR on diff
        step_start = time.time()
        text_annotations, ocr_visualization = self._detect_text_annotations_with_viz(
            annotated, diff_result.added_mask, width, height
        )
        annotations.extend(text_annotations)
        
        self._processing_steps.append(ProcessingStep(
            name="ocr_detection",
            description="Run OCR (Optical Character Recognition) on diff regions to detect text annotations",
            status="success" if text_annotations else "warning",
            data={
                "text_annotations_found": len(text_annotations),
                "detected_texts": [
                    {
                        "text": a.text_content,
                        "confidence": a.properties.get("confidence", 0),
                        "position": a.position,
                    }
                    for a in text_annotations
                ],
                "ocr_enabled": self.ocr_reader is not False,
            },
            images={
                "ocr_visualization": self._encode_image_base64(ocr_visualization) if ocr_visualization is not None else "",
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Step 4: Detect shape annotations (arrows, lines, rectangles)
        step_start = time.time()
        shape_annotations, shape_visualization = self._detect_shape_annotations_with_viz(
            annotated, diff_result.added_mask, width, height
        )
        annotations.extend(shape_annotations)
        
        self._processing_steps.append(ProcessingStep(
            name="shape_detection",
            description="Detect geometric shapes (arrows, lines, rectangles, circles) in diff regions",
            status="success" if shape_annotations else "warning",
            data={
                "shape_annotations_found": len(shape_annotations),
                "detected_shapes": [
                    {
                        "type": a.type.value if hasattr(a.type, 'value') else str(a.type),
                        "position": a.position,
                        "properties": a.properties,
                    }
                    for a in shape_annotations
                ],
            },
            images={
                "shape_visualization": self._encode_image_base64(shape_visualization) if shape_visualization is not None else "",
            },
            duration_ms=(time.time() - step_start) * 1000,
        ))
        
        # Store diff result for preservation score
        self._diff_result = diff_result
        
        # Final summary step
        self._processing_steps.append(ProcessingStep(
            name="annotation_summary",
            description="Summary of all detected annotations",
            status="success" if annotations else "warning",
            data={
                "total_annotations": len(annotations),
                "text_annotations": len(text_annotations),
                "shape_annotations": len(shape_annotations),
                "modification_score": diff_result.modification_score,
                "annotation_types": list(set(
                    a.type.value if hasattr(a.type, 'value') else str(a.type)
                    for a in annotations
                )),
            },
        ))
        
        return annotations
    
    def _detect_text_annotations_with_viz(
        self, 
        image: np.ndarray, 
        diff_mask: np.ndarray,
        width: int,
        height: int
    ) -> Tuple[List[Annotation], Optional[np.ndarray]]:
        """
        Detect text annotations using OCR and return visualization.
        
        Returns:
            Tuple of (annotations list, visualization image)
        """
        annotations = []
        visualization = image.copy()
        
        if self.ocr_reader is False:
            return annotations, visualization
        
        try:
            results = self.ocr_reader.readtext(image)
            
            for bbox, text, confidence in results:
                if confidence < 0.3:
                    continue
                
                bbox = np.array(bbox)
                center_x = np.mean(bbox[:, 0])
                center_y = np.mean(bbox[:, 1])
                
                cx, cy = int(center_x), int(center_y)
                if 0 <= cy < diff_mask.shape[0] and 0 <= cx < diff_mask.shape[1]:
                    if diff_mask[cy, cx] > 0:
                        x_min, y_min = bbox.min(axis=0)
                        x_max, y_max = bbox.max(axis=0)
                        
                        annotations.append(Annotation(
                            type=AnnotationType.TEXT,
                            position={
                                "x": center_x / width,
                                "y": center_y / height,
                            },
                            bounds={
                                "x": (x_min / width, x_max / width),
                                "y": (y_min / height, y_max / height),
                            },
                            text_content=text,
                            properties={
                                "confidence": confidence,
                                "source": "ocr",
                            },
                        ))
                        
                        # Draw on visualization
                        pts = bbox.astype(np.int32)
                        cv2.polylines(visualization, [pts], True, (0, 255, 0), 2)
                        cv2.putText(
                            visualization, 
                            f"{text} ({confidence:.2f})", 
                            (int(x_min), int(y_min) - 5),
                            cv2.FONT_HERSHEY_SIMPLEX, 
                            0.5, 
                            (0, 255, 0), 
                            1
                        )
        except Exception as e:
            print(f"OCR error: {e}")
        
        return annotations, visualization
    
    def _detect_shape_annotations_with_viz(
        self, 
        image: np.ndarray, 
        diff_mask: np.ndarray,
        width: int,
        height: int
    ) -> Tuple[List[Annotation], Optional[np.ndarray]]:
        """
        Detect shape annotations and return visualization.
        
        Returns:
            Tuple of (annotations list, visualization image)
        """
        annotations = []
        visualization = image.copy()
        
        # Find contours in diff mask
        contours, _ = cv2.findContours(
            diff_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )
        
        for i, contour in enumerate(contours):
            area = cv2.contourArea(contour)
            if area < self.min_contour_area:
                continue
            
            x, y, w, h = cv2.boundingRect(contour)
            shape_type, properties = self._classify_shape(contour, diff_mask[y:y+h, x:x+w])
            
            if shape_type:
                annotations.append(Annotation(
                    type=shape_type,
                    position={
                        "x": (x + w/2) / width,
                        "y": (y + h/2) / height,
                    },
                    bounds={
                        "x": (x / width, (x + w) / width),
                        "y": (y / height, (y + h) / height),
                    },
                    properties={
                        **properties,
                        "area": area,
                        "source": "shape_detection",
                    },
                ))
                
                # Draw on visualization with color based on type
                color = self._get_shape_color(shape_type)
                cv2.drawContours(visualization, [contour], -1, color, 2)
                cv2.rectangle(visualization, (x, y), (x + w, y + h), color, 1)
                label = shape_type.value if hasattr(shape_type, 'value') else str(shape_type)
                cv2.putText(
                    visualization, 
                    label, 
                    (x, y - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 
                    0.4, 
                    color, 
                    1
                )
        
        # Detect lines using Hough transform
        line_annotations = self._detect_lines(diff_mask, width, height)
        annotations.extend(line_annotations)
        
        # Draw lines on visualization
        edges = cv2.Canny(diff_mask, 50, 150)
        lines = cv2.HoughLinesP(
            edges, rho=1, theta=np.pi / 180,
            threshold=self.line_threshold, minLineLength=30, maxLineGap=10
        )
        if lines is not None:
            for line in lines:
                x1, y1, x2, y2 = line[0]
                cv2.line(visualization, (x1, y1), (x2, y2), (255, 0, 255), 2)
        
        return annotations, visualization
    
    def _get_shape_color(self, shape_type: AnnotationType) -> Tuple[int, int, int]:
        """Get visualization color for a shape type."""
        colors = {
            AnnotationType.ARROW: (0, 0, 255),       # Red
            AnnotationType.TEXT: (0, 255, 0),        # Green
            AnnotationType.ENCLOSURE: (255, 0, 0),   # Blue
            AnnotationType.REFERENCE_LINE: (255, 0, 255),  # Magenta
            AnnotationType.HIGHLIGHT: (0, 255, 255), # Yellow
            AnnotationType.TREND_LINE: (255, 255, 0), # Cyan
        }
        return colors.get(shape_type, (128, 128, 128))
    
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
        """Calculate preservation score based on diff."""
        if hasattr(self, "_diff_result"):
            # Low modification score means good preservation
            return 1.0 - min(self._diff_result.modification_score * 3, 1.0)
        return 1.0
    
    def _get_image_path(self, content: Any) -> Optional[str]:
        """Get image path from content."""
        if isinstance(content, str):
            if Path(content).exists():
                return content
        elif isinstance(content, dict):
            return content.get("path") or content.get("image_path")
        return None
    
    def _detect_text_annotations(
        self, 
        image: np.ndarray, 
        diff_mask: np.ndarray,
        width: int,
        height: int
    ) -> List[Annotation]:
        """
        Detect text annotations using OCR.
        
        Args:
            image: Annotated image
            diff_mask: Binary mask of added regions
            width, height: Image dimensions
            
        Returns:
            List of text Annotation objects
        """
        annotations = []
        
        if self.ocr_reader is False:
            return annotations
        
        try:
            # Run OCR on the full image
            results = self.ocr_reader.readtext(image)
            
            for bbox, text, confidence in results:
                if confidence < 0.3:
                    continue
                
                # Check if this text is in a diff region
                # Get center of bounding box
                bbox = np.array(bbox)
                center_x = np.mean(bbox[:, 0])
                center_y = np.mean(bbox[:, 1])
                
                # Check if center is in diff mask
                cx, cy = int(center_x), int(center_y)
                if 0 <= cy < diff_mask.shape[0] and 0 <= cx < diff_mask.shape[1]:
                    if diff_mask[cy, cx] > 0:
                        # This text is in a diff region - likely an annotation
                        x_min, y_min = bbox.min(axis=0)
                        x_max, y_max = bbox.max(axis=0)
                        
                        annotations.append(Annotation(
                            type=AnnotationType.TEXT,
                            position={
                                "x": center_x / width,
                                "y": center_y / height,
                            },
                            bounds={
                                "x": (x_min / width, x_max / width),
                                "y": (y_min / height, y_max / height),
                            },
                            text_content=text,
                            properties={
                                "confidence": confidence,
                                "source": "ocr",
                            },
                        ))
        except Exception as e:
            print(f"OCR error: {e}")
        
        return annotations
    
    def _detect_shape_annotations(
        self, 
        image: np.ndarray, 
        diff_mask: np.ndarray,
        width: int,
        height: int
    ) -> List[Annotation]:
        """
        Detect shape annotations (arrows, lines, rectangles).
        
        Args:
            image: Annotated image
            diff_mask: Binary mask of added regions
            width, height: Image dimensions
            
        Returns:
            List of shape Annotation objects
        """
        annotations = []
        
        # Find contours in diff mask
        contours, _ = cv2.findContours(
            diff_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )
        
        for contour in contours:
            area = cv2.contourArea(contour)
            if area < self.min_contour_area:
                continue
            
            # Get bounding box
            x, y, w, h = cv2.boundingRect(contour)
            
            # Analyze shape
            shape_type, properties = self._classify_shape(contour, diff_mask[y:y+h, x:x+w])
            
            if shape_type:
                annotations.append(Annotation(
                    type=shape_type,
                    position={
                        "x": (x + w/2) / width,
                        "y": (y + h/2) / height,
                    },
                    bounds={
                        "x": (x / width, (x + w) / width),
                        "y": (y / height, (y + h) / height),
                    },
                    properties={
                        **properties,
                        "area": area,
                        "source": "shape_detection",
                    },
                ))
        
        # Detect lines using Hough transform
        line_annotations = self._detect_lines(diff_mask, width, height)
        annotations.extend(line_annotations)
        
        return annotations
    
    def _classify_shape(
        self, 
        contour: np.ndarray, 
        roi: np.ndarray
    ) -> Tuple[Optional[AnnotationType], Dict[str, Any]]:
        """
        Classify a contour as a specific shape type.
        
        Args:
            contour: OpenCV contour
            roi: Region of interest from diff mask
            
        Returns:
            Tuple of (AnnotationType, properties dict)
        """
        properties = {}
        
        # Get contour properties
        area = cv2.contourArea(contour)
        perimeter = cv2.arcLength(contour, True)
        
        if perimeter == 0:
            return None, {}
        
        # Circularity
        circularity = 4 * math.pi * area / (perimeter * perimeter)
        properties["circularity"] = circularity
        
        # Approximate polygon
        epsilon = 0.02 * perimeter
        approx = cv2.approxPolyDP(contour, epsilon, True)
        num_vertices = len(approx)
        properties["vertices"] = num_vertices
        
        # Aspect ratio
        x, y, w, h = cv2.boundingRect(contour)
        aspect_ratio = w / h if h > 0 else 1
        properties["aspect_ratio"] = aspect_ratio
        
        # Classify based on properties
        
        # Circle/ellipse: high circularity
        if circularity > 0.7:
            return AnnotationType.ENCLOSURE, properties
        
        # Rectangle: 4 vertices, low circularity
        if num_vertices == 4 and circularity < 0.8:
            return AnnotationType.ENCLOSURE, properties
        
        # Arrow: triangular tip detection
        if self._is_arrow_shape(contour, approx):
            properties["is_arrow"] = True
            return AnnotationType.ARROW, properties
        
        # Line: high aspect ratio (very long and thin)
        if aspect_ratio > 5 or aspect_ratio < 0.2:
            return AnnotationType.REFERENCE_LINE, properties
        
        # Triangle (could be arrow head)
        if num_vertices == 3:
            return AnnotationType.ARROW, properties
        
        # Default to highlight for irregular shapes
        if area > 1000:
            return AnnotationType.HIGHLIGHT, properties
        
        return None, properties
    
    def _is_arrow_shape(self, contour: np.ndarray, approx: np.ndarray) -> bool:
        """
        Check if a contour looks like an arrow.
        
        Args:
            contour: OpenCV contour
            approx: Approximated polygon
            
        Returns:
            True if shape appears to be an arrow
        """
        # Arrows typically have 7 vertices (shaft + head)
        # or are very elongated with a triangular end
        
        if len(approx) in [5, 6, 7]:
            # Check for triangular tip
            # Find the most acute angle
            min_angle = 180
            for i in range(len(approx)):
                p1 = approx[i - 1][0]
                p2 = approx[i][0]
                p3 = approx[(i + 1) % len(approx)][0]
                
                v1 = p1 - p2
                v2 = p3 - p2
                
                cos_angle = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-6)
                angle = math.degrees(math.acos(np.clip(cos_angle, -1, 1)))
                min_angle = min(min_angle, angle)
            
            # Arrow heads have acute angles
            if min_angle < self.arrow_angle_threshold:
                return True
        
        return False
    
    def _detect_lines(
        self, 
        diff_mask: np.ndarray,
        width: int,
        height: int
    ) -> List[Annotation]:
        """
        Detect line annotations using Hough transform.
        
        Args:
            diff_mask: Binary mask of added regions
            width, height: Image dimensions
            
        Returns:
            List of line Annotation objects
        """
        annotations = []
        
        # Apply edge detection
        edges = cv2.Canny(diff_mask, 50, 150)
        
        # Detect lines
        lines = cv2.HoughLinesP(
            edges,
            rho=1,
            theta=np.pi / 180,
            threshold=self.line_threshold,
            minLineLength=30,
            maxLineGap=10
        )
        
        if lines is None:
            return annotations
        
        for line in lines:
            x1, y1, x2, y2 = line[0]
            
            # Calculate line properties
            length = math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)
            angle = math.degrees(math.atan2(y2 - y1, x2 - x1))
            
            # Filter very short lines
            if length < 20:
                continue
            
            annotations.append(Annotation(
                type=AnnotationType.REFERENCE_LINE,
                position={
                    "x": (x1 + x2) / 2 / width,
                    "y": (y1 + y2) / 2 / height,
                },
                bounds={
                    "x": (min(x1, x2) / width, max(x1, x2) / width),
                    "y": (min(y1, y2) / height, max(y1, y2) / height),
                },
                properties={
                    "length": length,
                    "angle": angle,
                    "source": "hough_lines",
                },
            ))
        
        return annotations
    
    def _calculate_accuracy_score(self, annotations: List[Annotation]) -> float:
        """
        Calculate accuracy score with CV-specific logic.
        
        Considers confidence scores from detection.
        """
        base_score = super()._calculate_accuracy_score(annotations)
        
        # Adjust based on detection confidence
        if annotations:
            confidences = [
                a.properties.get("confidence", 0.5)
                for a in annotations
                if "confidence" in a.properties
            ]
            if confidences:
                avg_confidence = sum(confidences) / len(confidences)
                base_score = (base_score + avg_confidence) / 2
        
        return base_score


# Register this evaluator
EvaluatorFactory.register_evaluator("annotation_cv", CVAnnotationEvaluator)

