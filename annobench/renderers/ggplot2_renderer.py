"""
ggplot2 Renderer

Renders R/ggplot2 code to PNG images using Rscript.

Requirements:
- R must be installed and available in PATH
- ggplot2 package must be installed in R
"""

import asyncio
import os
import shutil
import tempfile
from pathlib import Path
from typing import List, Optional

from . import RendererFactory
from .base_renderer import BaseRenderer, RendererResult


@RendererFactory.register("ggplot2")
class GGPlot2Renderer(BaseRenderer):
    """Renderer for R/ggplot2 code."""

    def __init__(self):
        self._r_path: Optional[str] = None
        self._check_r_installation()

    def _check_r_installation(self) -> None:
        """Find the R installation."""
        # Check common R locations
        r_paths = [
            "Rscript",  # In PATH
            "/usr/bin/Rscript",
            "/usr/local/bin/Rscript",
            "/opt/R/bin/Rscript",
            "/opt/homebrew/bin/Rscript",  # macOS Homebrew
        ]

        for path in r_paths:
            if shutil.which(path):
                self._r_path = path
                return

    @property
    def name(self) -> str:
        return "ggplot2 Renderer"

    @property
    def description(self) -> str:
        return "Renders R/ggplot2 code to PNG using Rscript"

    @property
    def file_extensions(self) -> List[str]:
        return [".R", ".r"]

    @property
    def timeout_seconds(self) -> int:
        return 60  # R can be slow to start

    def is_available(self) -> bool:
        """Check if R and ggplot2 are available."""
        if not self._r_path:
            return False

        # Quick check if R can run
        try:
            import subprocess
            result = subprocess.run(
                [self._r_path, "--version"],
                capture_output=True,
                timeout=10,
            )
            return result.returncode == 0
        except Exception:
            return False

    def _wrap_code_for_png(self, code: str, output_path: str, width: int = 800, height: int = 600) -> str:
        """
        Wrap the ggplot2 code to output a PNG file.

        This handles common ggplot2 patterns:
        1. Code that assigns to a variable (p <- ggplot(...))
        2. Code that uses print(ggplot(...))
        3. Code that just calls ggplot(...) directly
        """
        # Escape the output path for R
        escaped_path = output_path.replace("\\", "\\\\")

        wrapper = f'''
# Suppress startup messages
suppressPackageStartupMessages({{
    library(ggplot2)
}})

# Set up PNG output
png("{escaped_path}", width = {width}, height = {height}, res = 100)

# Create a function to capture the plot
.render_plot <- function() {{
{self._indent_code(code, 4)}
}}

# Execute and capture any ggplot object
.result <- .render_plot()

# If result is a ggplot object, print it
if (inherits(.result, "ggplot") || inherits(.result, "gg")) {{
    print(.result)
}}

# Close the device
dev.off()

# Signal success
cat("RENDER_SUCCESS\\n")
'''
        return wrapper

    def _indent_code(self, code: str, spaces: int) -> str:
        """Indent code by the specified number of spaces."""
        indent = " " * spaces
        lines = code.split("\n")
        return "\n".join(indent + line for line in lines)

    async def render(
        self,
        code: str,
        width: int = 800,
        height: int = 600,
        **kwargs
    ) -> RendererResult:
        """
        Render ggplot2 code to PNG.

        Args:
            code: R/ggplot2 code to render.
            width: Output image width in pixels.
            height: Output image height in pixels.

        Returns:
            RendererResult with PNG data or error.
        """
        # Validate
        validation_error = self.validate_code(code)
        if validation_error:
            return RendererResult.from_error(validation_error)

        if not self.is_available():
            return RendererResult.from_error(
                "R is not installed or not available. Please install R and the ggplot2 package."
            )

        # Create temp directory for output
        temp_dir = tempfile.mkdtemp(prefix="ggplot2_render_")
        try:
            output_path = os.path.join(temp_dir, "output.png")
            script_path = os.path.join(temp_dir, "script.R")

            # Write the wrapped script
            wrapped_code = self._wrap_code_for_png(code, output_path, width, height)
            with open(script_path, "w") as f:
                f.write(wrapped_code)

            # Run Rscript
            process = await asyncio.create_subprocess_exec(
                self._r_path,
                "--vanilla",  # Don't load/save workspace
                "--slave",    # Minimal output
                script_path,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=temp_dir,
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=self.timeout_seconds,
                )
            except asyncio.TimeoutError:
                process.kill()
                return RendererResult.from_error(
                    f"Rendering timed out after {self.timeout_seconds} seconds",
                    logs=f"Process killed due to timeout",
                )

            stdout_str = stdout.decode("utf-8", errors="replace")
            stderr_str = stderr.decode("utf-8", errors="replace")
            logs = f"STDOUT:\n{stdout_str}\n\nSTDERR:\n{stderr_str}"

            # Check for success
            if process.returncode != 0:
                return RendererResult.from_error(
                    f"R script failed with exit code {process.returncode}",
                    logs=logs,
                )

            if "RENDER_SUCCESS" not in stdout_str:
                return RendererResult.from_error(
                    "Rendering did not complete successfully",
                    logs=logs,
                )

            # Read the output PNG
            if not os.path.exists(output_path):
                return RendererResult.from_error(
                    "Output PNG file was not created",
                    logs=logs,
                )

            with open(output_path, "rb") as f:
                png_data = f.read()

            if len(png_data) == 0:
                return RendererResult.from_error(
                    "Output PNG file is empty",
                    logs=logs,
                )

            return RendererResult.from_png_bytes(png_data, logs=logs)

        finally:
            # Clean up temp directory
            try:
                shutil.rmtree(temp_dir)
            except Exception:
                pass  # Best effort cleanup

    def validate_code(self, code: str) -> Optional[str]:
        """Validate R code."""
        base_error = super().validate_code(code)
        if base_error:
            return base_error

        # Check for potentially dangerous operations
        dangerous_patterns = [
            "system(",
            "system2(",
            "shell(",
            "Sys.setenv(",
            "unlink(",
            "file.remove(",
            "download.file(",
            "source(",  # Could source external files
        ]

        code_lower = code.lower()
        for pattern in dangerous_patterns:
            if pattern.lower() in code_lower:
                return f"Code contains potentially unsafe operation: {pattern}"

        return None
