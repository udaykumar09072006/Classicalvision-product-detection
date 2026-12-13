import argparse
import os
import time
from typing import Any, Dict

import cv2
import numpy as np

from detection.classification import classify_candidate
from detection.contours import extract_candidates
from detection.duplicate_removal import suppress_duplicates
from detection.segmentation import generate_color_masks
from processing.features import extract_region_features
from processing.preprocessing import preprocess_image
from utils.config import PipelineConfig
from utils.export import detections_to_csv, detections_to_json
from visualization.annotations import draw_detections


def run_pipeline(bgr_image: np.ndarray, config: PipelineConfig | None = None) -> Dict[str, Any]:
    """Execute the complete 7-step training-free classical CV pipeline on a BGR image."""
    cfg = config or PipelineConfig()
    t0 = time.perf_counter()

    orig_h, orig_w = bgr_image.shape[:2]
    resized_bgr, blurred_bgr, hsv_image, gray_image, scale = preprocess_image(bgr_image, cfg)
    proc_h, proc_w = resized_bgr.shape[:2]

    masks = generate_color_masks(blurred_bgr, hsv_image, cfg)

    all_candidates = []
    contours_considered = 0
    watershed_splits = 0

    for mask_key in ("red", "orange", "unknown"):
        if mask_key == "unknown" and not cfg.detect_unknowns:
            continue
        cands, considered, splits = extract_candidates(
            masks[mask_key], blurred_bgr, mask_key.upper(), cfg
        )
        all_candidates.extend(cands)
        contours_considered += considered
        watershed_splits += splits

    inv_scale = 1.0 / scale
    inv_area_scale = inv_scale * inv_scale

    classified = []
    for cand in all_candidates:
        feats = extract_region_features(cand["mask"], hsv_image, gray_image, cfg)
        cls = classify_candidate(cand, feats, cfg)
        x, y, bw, bh = cand["bbox"]
        orig_bbox = (
            int(round(x * inv_scale)),
            int(round(y * inv_scale)),
            int(round(bw * inv_scale)),
            int(round(bh * inv_scale)),
        )
        if cls["category"] == "UNKNOWN" and (
            feats["mean_s"] < 45 or cls["match_score"] < max(40, cfg.min_match_score - 6)
        ):
            continue
        classified.append(
            {
                "category": cls["category"],
                "bbox": orig_bbox,
                "area": int(round(cand["area"] * inv_area_scale)),
                "circularity": round(cand["circularity"], 4),
                "solidity": round(cand["solidity"], 4),
                "aspect_ratio": round(cand["aspect_ratio"], 4),
                "color_score": cls["color_score"],
                "shape_score": cls["shape_score"],
                "match_score": cls["match_score"],
                "watershed_split": cand["watershed_split"],
                "decision_rule": cls["decision_rule"],
                "features": feats,
            }
        )

    kept, dupes_removed = suppress_duplicates(classified, cfg.iou_threshold)
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    annotated_bgr = draw_detections(bgr_image, kept)
    counts = {
        "total": len(kept),
        "apples": sum(1 for d in kept if d["category"] == "APPLE"),
        "oranges": sum(1 for d in kept if d["category"] == "ORANGE"),
        "unknowns": sum(1 for d in kept if d["category"] == "UNKNOWN"),
    }

    processing_info = {
        "original_dimensions": f"{orig_w}x{orig_h}",
        "processed_dimensions": f"{proc_w}x{proc_h}",
        "processing_time_ms": elapsed_ms,
        "contours_considered": contours_considered,
        "watershed_splits": watershed_splits,
        "duplicates_removed": dupes_removed,
        "final_detections": len(kept),
    }

    return {
        "detections": kept,
        "counts": counts,
        "processing_info": processing_info,
        "annotated_bgr": annotated_bgr,
        "masks": masks,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="ClassicalVision – Training-Free Product Detection CLI"
    )
    parser.add_argument(
        "--image",
        default="samples/test_image.jpg",
        help="Path to input JPG/PNG image",
    )
    parser.add_argument(
        "--out-dir",
        default="output",
        help="Directory to save annotated PNG, JSON, and CSV outputs",
    )
    args = parser.parse_args()

    image = cv2.imread(args.image)
    if image is None:
        raise FileNotFoundError(f"Could not read image at {args.image}")

    result = run_pipeline(image)
    os.makedirs(args.out_dir, exist_ok=True)

    cv2.imwrite(os.path.join(args.out_dir, "annotated.png"), result["annotated_bgr"])
    with open(os.path.join(args.out_dir, "detections.json"), "w", encoding="utf-8") as f:
        f.write(
            detections_to_json(
                result["detections"], result["counts"], result["processing_info"]
            )
        )
    with open(os.path.join(args.out_dir, "summary.csv"), "w", encoding="utf-8") as f:
        f.write(detections_to_csv(result["detections"]))

    print("Counts:", result["counts"])
    print("Info:", result["processing_info"])


if __name__ == "__main__":
    main()
