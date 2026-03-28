"""
Pixel-level diff between original and annotated chart rasters.
"""

from dataclasses import dataclass, field
from typing import Any

import cv2
import numpy as np


def sanitize_for_json(obj: Any) -> Any:
    """Recursively convert numpy types and dataclasses to Python native types for JSON serialization."""
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, np.integer):
        return int(obj)
    elif isinstance(obj, np.floating):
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
class DiffResult:
    """Result of visual diff computation."""
    diff_raster: np.ndarray | None
    diff_raster_path: str | None
    added_mask: np.ndarray | None
    modification_score: float
    added_regions: list[dict[str, Any]]
    metadata: dict[str, Any] = field(default_factory=dict)


class DiffProcessor:
    """Compute pixel-level differences between original and annotated chart rasters."""

    def __init__(self, config: dict[str, Any] | None = None):
        self.config = config or {}
        self.diff_threshold = self.config.get("diff_threshold", 30)
        self.noise_filter_size = self.config.get("noise_filter_size", 50)
        self.morph_kernel_size = self.config.get("morph_kernel_size", 3)

    def pixel_diff(
        self,
        original_path: str,
        annotated_path: str,
        output_path: str | None = None,
    ) -> DiffResult:
        """Compute pixel-level difference between two rasters on disk."""
        original = cv2.imread(original_path)
        annotated = cv2.imread(annotated_path)

        if original is None:
            raise ValueError(f"Could not load original raster: {original_path}")
        if annotated is None:
            raise ValueError(f"Could not load annotated raster: {annotated_path}")

        if original.shape != annotated.shape:
            annotated = cv2.resize(annotated, (original.shape[1], original.shape[0]))

        original_gray = cv2.cvtColor(original, cv2.COLOR_BGR2GRAY)
        annotated_gray = cv2.cvtColor(annotated, cv2.COLOR_BGR2GRAY)

        diff = cv2.absdiff(annotated_gray, original_gray)
        _, added_mask = cv2.threshold(diff, self.diff_threshold, 255, cv2.THRESH_BINARY)

        kernel = np.ones((self.morph_kernel_size, self.morph_kernel_size), np.uint8)
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_OPEN, kernel)
        added_mask = cv2.morphologyEx(added_mask, cv2.MORPH_CLOSE, kernel)

        contours, _ = cv2.findContours(added_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        added_regions = []
        height, width = original.shape[:2]
        for contour in contours:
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
                })

        diff_colored = np.zeros_like(annotated)
        diff_colored[added_mask > 0] = annotated[added_mask > 0]

        total_pixels = height * width
        changed_pixels = np.sum(added_mask > 0)
        modification_score = changed_pixels / total_pixels if total_pixels > 0 else 0

        saved_path = None
        if output_path:
            cv2.imwrite(output_path, diff_colored)
            saved_path = output_path

        return DiffResult(
            diff_raster=diff_colored,
            diff_raster_path=saved_path,
            added_mask=added_mask,
            modification_score=modification_score,
            added_regions=added_regions,
            metadata={
                "original_shape": original.shape,
                "annotated_shape": annotated.shape,
                "num_contours": len(contours),
                "filtered_regions": len(added_regions),
            },
        )
