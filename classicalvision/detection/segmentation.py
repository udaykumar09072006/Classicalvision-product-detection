from typing import Dict, Tuple

import cv2
import numpy as np

from utils.config import PipelineConfig


def generate_color_masks(
    blurred_bgr: np.ndarray, hsv_image: np.ndarray, config: PipelineConfig
) -> Dict[str, np.ndarray]:
    """
    Step 2 & Step 3: Dual-range Red HSV mask, Orange HSV mask, optional Unknown
    foreground mask, plus resolution-scaled morphological opening, closing, and hole filling.
    """
    # Dual-range Red mask (hue wrap-around near 0 and 179)
    lower_red_1 = np.array([0, config.red_sat_min, config.red_val_min], dtype=np.uint8)
    upper_red_1 = np.array([config.red_hue_low_max, 255, 255], dtype=np.uint8)
    lower_red_2 = np.array([config.red_hue_high_min, config.red_sat_min, config.red_val_min], dtype=np.uint8)
    upper_red_2 = np.array([179, 255, 255], dtype=np.uint8)

    red_raw = cv2.bitwise_or(
        cv2.inRange(hsv_image, lower_red_1, upper_red_1),
        cv2.inRange(hsv_image, lower_red_2, upper_red_2),
    )

    # Orange mask
    lower_orange = np.array([config.orange_hue_min, config.orange_sat_min, config.orange_val_min], dtype=np.uint8)
    upper_orange = np.array([config.orange_hue_max, 255, 255], dtype=np.uint8)
    orange_raw = cv2.inRange(hsv_image, lower_orange, upper_orange)

    h, w = hsv_image.shape[:2]
    red_clean = _morph_clean(red_raw, w, h, config)
    orange_clean = _morph_clean(orange_raw, w, h, config)

    unknown_clean = np.zeros((h, w), dtype=np.uint8)
    if config.detect_unknowns:
        unknown_raw = _segment_unknown_foreground(blurred_bgr, hsv_image, config)
        target_union = cv2.bitwise_or(red_clean, orange_clean)
        excluded = cv2.dilate(target_union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
        unknown_raw = cv2.bitwise_and(unknown_raw, cv2.bitwise_not(excluded))
        unknown_clean = _morph_clean(unknown_raw, w, h, config)

    return {
        "red_raw": red_raw,
        "orange_raw": orange_raw,
        "red": red_clean,
        "orange": orange_clean,
        "unknown": unknown_clean,
    }


def _morph_clean(
    mask: np.ndarray, width: int, height: int, config: PipelineConfig
) -> np.ndarray:
    res_scale = max(0.65, min(1.5, max(width, height) / 720.0))
    open_k = max(3, int(round(config.morph_open_radius * 2 * res_scale)) | 1)
    close_k = max(3, int(round(config.morph_close_radius * 2 * res_scale)) | 1)

    k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_k, open_k))
    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_k, close_k))

    cleaned = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k_open)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, k_close)
    cleaned = _fill_holes(cleaned)

    if config.extra_dilate_passes > 0:
        k_d = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        cleaned = cv2.dilate(cleaned, k_d, iterations=config.extra_dilate_passes)
    if config.extra_erode_passes > 0:
        k_e = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        cleaned = cv2.erode(cleaned, k_e, iterations=config.extra_erode_passes)

    return cleaned


def _fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape[:2]
    flood = mask.copy()
    ff_mask = np.zeros((h + 2, w + 2), dtype=np.uint8)
    cv2.floodFill(flood, ff_mask, (0, 0), 255)
    holes = cv2.bitwise_not(flood)
    return cv2.bitwise_or(mask, holes)


def _segment_unknown_foreground(
    blurred_bgr: np.ndarray, hsv_image: np.ndarray, config: PipelineConfig
) -> np.ndarray:
    h, w = hsv_image.shape[:2]
    sat = hsv_image[:, :, 1]
    val = hsv_image[:, :, 2]

    # Estimate plain background BGR from low-saturation border pixels
    border = max(4, int(round(min(h, w) * 0.03)))
    border_mask = np.zeros((h, w), dtype=bool)
    border_mask[:border, :] = True
    border_mask[-border:, :] = True
    border_mask[:, :border] = True
    border_mask[:, -border:] = True
    bg_pixels = blurred_bgr[border_mask & (sat <= 55)]

    if len(bg_pixels) >= 20:
        bg_bgr = np.median(bg_pixels, axis=0).astype(np.float32)
    else:
        bg_bgr = np.array([215.0, 220.0, 220.0], dtype=np.float32)

    diff = blurred_bgr.astype(np.float32) - bg_bgr
    mean_delta = np.mean(diff, axis=2, keepdims=True)
    chroma_diff = np.sqrt(np.sum((diff - mean_delta) ** 2, axis=2))
    total_diff = np.sqrt(np.sum(diff ** 2, axis=2))

    is_chromatic = (sat >= config.unknown_sat_min) & (val >= 35)
    is_contrast = (chroma_diff >= config.unknown_bg_diff_min * 0.72) & (sat >= 36)
    is_dark_fg = (total_diff >= 125.0) & (val <= 105)
    return np.where(is_chromatic | is_contrast | is_dark_fg, 255, 0).astype(np.uint8)
