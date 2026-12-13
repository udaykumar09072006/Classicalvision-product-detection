from typing import Tuple

import cv2
import numpy as np

from utils.config import PipelineConfig


def preprocess_image(
    bgr_image: np.ndarray, config: PipelineConfig
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, float]:
    """
    Step 1: Resize preserving aspect ratio, optional contrast normalization,
    Gaussian blur, and BGR -> HSV conversion.

    Returns:
        resized_bgr, blurred_bgr, hsv_image, gray_image, scale_factor
    """
    orig_h, orig_w = bgr_image.shape[:2]
    max_dim = max(orig_h, orig_w)
    scale_factor = config.max_dimension / max_dim if max_dim > config.max_dimension else 1.0

    new_w = max(16, int(round(orig_w * scale_factor)))
    new_h = max(16, int(round(orig_h * scale_factor)))

    resized_bgr = cv2.resize(
        bgr_image, (new_w, new_h), interpolation=cv2.INTER_AREA if scale_factor < 1.0 else cv2.INTER_LINEAR
    )

    working = resized_bgr.copy()
    if config.normalize_contrast:
        working = _percentile_contrast_stretch(working)

    k = config.blur_kernel_size
    if k % 2 == 0:
        k += 1
    blurred_bgr = cv2.GaussianBlur(working, (k, k), 0)
    hsv_image = cv2.cvtColor(blurred_bgr, cv2.COLOR_BGR2HSV)
    gray_image = cv2.cvtColor(blurred_bgr, cv2.COLOR_BGR2GRAY)

    return resized_bgr, blurred_bgr, hsv_image, gray_image, scale_factor


def _percentile_contrast_stretch(bgr: np.ndarray) -> np.ndarray:
    """Gentle 1.5%..98.5% luminance stretch when image contrast is compressed."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    p_low, p_high = np.percentile(gray, [1.5, 98.5])
    span = float(p_high - p_low)
    if span < 30.0 or span > 165.0:
        return bgr

    scale = 235.0 / span
    stretched = (bgr.astype(np.float32) - p_low) * scale + 10.0
    return np.clip(stretched, 0, 255).astype(np.uint8)
