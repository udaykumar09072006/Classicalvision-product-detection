from typing import List, Tuple

import cv2
import numpy as np

from utils.config import PipelineConfig


def maybe_separate_touching(
    comp_mask: np.ndarray,
    bgr_crop: np.ndarray,
    median_single_area: float,
    area: float,
    solidity: float,
    aspect_ratio: float,
    config: PipelineConfig,
) -> Tuple[List[np.ndarray], bool]:
    """
    Step 5: Conditional Watershed-based touching object separation.
    Uses distance transform + local maxima + saddle-depth validation,
    and only runs OpenCV watershed when connected geometry suggests touching objects.
    """
    if not config.enable_watershed:
        return [comp_mask], False

    dist = cv2.distanceTransform(comp_mask, cv2.DIST_L2, 5)
    dist_smooth = cv2.GaussianBlur(dist, (3, 3), 0)
    max_dist = float(np.max(dist_smooth))
    if max_dist < 8.0:
        return [comp_mask], False

    min_peak_val = max(7.0, max_dist * config.watershed_peak_ratio)

    # Local maxima detection via 5x5 dilation comparison
    dilated = cv2.dilate(dist_smooth, np.ones((5, 5), dtype=np.uint8))
    peak_mask = (dist_smooth == dilated) & (dist_smooth >= min_peak_val)
    ys, xs = np.where(peak_mask)
    if len(xs) < 2:
        return [comp_mask], False

    # Sort peaks descending by distance value and enforce NMS + saddle check
    peaks = sorted(
        [(int(x), int(y), float(dist_smooth[y, x])) for x, y in zip(xs, ys)],
        key=lambda p: p[2],
        reverse=True,
    )

    selected: List[Tuple[int, int, float]] = []
    for px, py, pd in peaks:
        keep = True
        for ex, ey, ed in selected:
            center_dist = float(np.hypot(px - ex, py - ey))
            min_rad = min(pd, ed)
            if center_dist < min_rad * (1.0 + config.watershed_min_peak_dist_ratio * 0.5):
                keep = False
                break

            steps = max(8, int(np.ceil(center_dist)))
            line_x = np.round(np.linspace(ex, px, steps)).astype(int)
            line_y = np.round(np.linspace(ey, py, steps)).astype(int)
            min_along = float(np.min(dist_smooth[line_y, line_x]))
            if min_along > min_rad * config.watershed_saddle_ratio:
                keep = False
                break
        if keep:
            selected.append((px, py, pd))

    is_oversized = median_single_area > 0 and area > median_single_area * 1.48
    suggests_touching = len(selected) >= 2 and (
        is_oversized or solidity < 0.89 or aspect_ratio > 1.32
    )
    if not suggests_touching or len(selected) < 2:
        return [comp_mask], False

    # Prepare OpenCV markers: unknown=0, sure_bg=1, foreground markers=2..N+1
    sure_bg = cv2.dilate(comp_mask, np.ones((5, 5), dtype=np.uint8), iterations=2)
    markers = np.zeros(comp_mask.shape, dtype=np.int32)
    markers[sure_bg == 0] = 1

    for idx, (px, py, _) in enumerate(selected, start=2):
        cv2.circle(markers, (px, py), 3, int(idx), -1)

    ws_markers = cv2.watershed(bgr_crop.copy(), markers)

    sub_masks: List[np.ndarray] = []
    for idx in range(2, len(selected) + 2):
        region = np.where((ws_markers == idx) & (comp_mask > 0), 255, 0).astype(np.uint8)
        if np.count_nonzero(region) > 0:
            sub_masks.append(region)

    if len(sub_masks) <= 1:
        return [comp_mask], False

    return sub_masks, True
