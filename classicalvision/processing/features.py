from typing import Dict

import cv2
import numpy as np

from utils.config import PipelineConfig


def extract_region_features(
    mask: np.ndarray,
    hsv_image: np.ndarray,
    gray_image: np.ndarray,
    config: PipelineConfig,
) -> Dict[str, float]:
    """
    Step 6a: Extract handcrafted HSV color, pixel-ratio, and texture features
    within a candidate object's binary mask.
    """
    ys, xs = np.where(mask > 0)
    if len(ys) == 0:
        return {
            "mean_h": 0.0,
            "mean_s": 0.0,
            "mean_v": 0.0,
            "red_pixel_pct": 0.0,
            "orange_pixel_pct": 0.0,
            "texture_std_dev": 0.0,
            "specular_pct": 0.0,
        }

    region_hsv = hsv_image[ys, xs]
    h = region_hsv[:, 0].astype(np.float32)
    s = region_hsv[:, 1].astype(np.float32)
    v = region_hsv[:, 2].astype(np.float32)

    # Circular mean for Hue in [0, 179]
    angles = (h / 180.0) * (2.0 * np.pi)
    mean_angle = float(np.arctan2(np.mean(np.sin(angles)), np.mean(np.cos(angles))))
    if mean_angle < 0:
        mean_angle += 2.0 * np.pi
    mean_h = (mean_angle / (2.0 * np.pi)) * 180.0

    is_red = (
        ((h <= config.red_hue_low_max) | (h >= config.red_hue_high_min))
        & (s >= config.red_sat_min * 0.85)
        & (v >= config.red_val_min)
    )
    is_orange = (
        (h >= config.orange_hue_min)
        & (h <= config.orange_hue_max)
        & (s >= config.orange_sat_min * 0.85)
        & (v >= config.orange_val_min)
    )
    is_specular = (v > 215) & (s < 65)

    # Local Laplacian texture variation inside eroded core
    lap = np.abs(cv2.Laplacian(gray_image, cv2.CV_32F, ksize=1))
    texture_std_dev = float(np.std(lap[ys, xs]))

    return {
        "mean_h": float(mean_h),
        "mean_s": float(np.mean(s)),
        "mean_v": float(np.mean(v)),
        "red_pixel_pct": float(np.mean(is_red)),
        "orange_pixel_pct": float(np.mean(is_orange)),
        "texture_std_dev": texture_std_dev,
        "specular_pct": float(np.mean(is_specular)),
    }
