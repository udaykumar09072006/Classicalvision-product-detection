from typing import Any, Dict, List, Tuple

import cv2
import numpy as np

from detection.watershed import maybe_separate_touching
from utils.config import PipelineConfig


def extract_candidates(
    mask: np.ndarray,
    bgr_image: np.ndarray,
    source_mask: str,
    config: PipelineConfig,
) -> Tuple[List[Dict[str, Any]], int, int]:
    """
    Step 4 & Step 5: External contour extraction, geometric metrics (area, perimeter,
    circularity, aspect ratio, convex hull solidity), and conditional watershed split.
    """
    h, w = mask.shape[:2]
    image_area = float(h * w)
    min_area = max(40.0, image_area * config.min_area_ratio)
    max_area = image_area * config.max_area_ratio

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    contours_considered = len(contours)

    # Estimate typical single-object area from compact contours
    single_areas = []
    raw_info = []
    for cnt in contours:
        area = float(cv2.contourArea(cnt))
        if area < min_area * 0.6:
            continue
        x, y, bw, bh = cv2.boundingRect(cnt)
        hull = cv2.convexHull(cnt)
        hull_area = max(area, float(cv2.contourArea(hull)))
        solidity = area / hull_area if hull_area > 0 else 0.0
        aspect = max(bw, bh) / max(1.0, float(min(bw, bh)))
        raw_info.append((cnt, area, (x, y, bw, bh), solidity, aspect))
        if area >= min_area and solidity >= 0.85 and aspect <= 1.38:
            single_areas.append(area)

    median_single_area = float(np.median(single_areas)) if single_areas else 0.0

    candidates: List[Dict[str, Any]] = []
    watershed_splits = 0

    for cnt, area, (x, y, bw, bh), solidity, aspect in raw_info:
        if area < min_area:
            continue

        pad = 4
        x0 = max(0, x - pad)
        y0 = max(0, y - pad)
        x1 = min(w, x + bw + pad)
        y1 = min(h, y + bh + pad)

        comp_crop = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
        shifted_cnt = cnt - np.array([[[x0, y0]]])
        cv2.drawContours(comp_crop, [shifted_cnt], -1, 255, thickness=-1)
        bgr_crop = bgr_image[y0:y1, x0:x1]

        sub_crops, was_split = maybe_separate_touching(
            comp_crop, bgr_crop, median_single_area, area, solidity, aspect, config
        )
        if was_split:
            watershed_splits += 1

        for sub_crop in sub_crops:
            sub_cnts, _ = cv2.findContours(sub_crop, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not sub_cnts:
                continue
            sub_cnt = max(sub_cnts, key=cv2.contourArea)
            s_area = float(cv2.contourArea(sub_cnt))
            s_perim = float(cv2.arcLength(sub_cnt, True))
            if s_area < min_area or s_area > max_area or s_perim <= 0:
                continue

            circularity = min(1.0, (4.0 * np.pi * s_area) / (s_perim * s_perim))
            sx, sy, sbw, sbh = cv2.boundingRect(sub_cnt)
            s_aspect = max(sbw, sbh) / max(1.0, float(min(sbw, sbh)))
            s_hull = cv2.convexHull(sub_cnt)
            s_hull_area = max(s_area, float(cv2.contourArea(s_hull)))
            s_solidity = min(1.0, s_area / s_hull_area)

            if (
                circularity >= config.min_circularity
                and s_solidity >= config.min_solidity
                and s_aspect <= config.max_aspect_ratio
            ):
                full_mask = np.zeros((h, w), dtype=np.uint8)
                full_mask[y0:y1, x0:x1] = sub_crop
                candidates.append(
                    {
                        "source_mask": source_mask,
                        "bbox": (x0 + sx, y0 + sy, sbw, sbh),
                        "area": int(round(s_area)),
                        "perimeter": s_perim,
                        "circularity": circularity,
                        "aspect_ratio": s_aspect,
                        "solidity": s_solidity,
                        "watershed_split": was_split,
                        "mask": full_mask,
                    }
                )

    return candidates, contours_considered, watershed_splits
