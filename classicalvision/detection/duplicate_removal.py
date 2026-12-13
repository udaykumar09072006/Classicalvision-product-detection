from typing import Any, Dict, List, Tuple


def compute_iou_and_containment(
    box_a: Tuple[int, int, int, int], box_b: Tuple[int, int, int, int]
) -> Tuple[float, float]:
    ax, ay, aw, ah = box_a
    bx, by, bw, bh = box_b

    x1 = max(ax, bx)
    y1 = max(ay, by)
    x2 = min(ax + aw, bx + bw)
    y2 = min(ay + ah, by + bh)

    if x2 <= x1 or y2 <= y1:
        return 0.0, 0.0

    inter = float((x2 - x1) * (y2 - y1))
    area_a = float(aw * ah)
    area_b = float(bw * bh)
    union = area_a + area_b - inter
    iou = inter / union if union > 0 else 0.0
    containment = inter / min(area_a, area_b) if min(area_a, area_b) > 0 else 0.0
    return iou, containment


def suppress_duplicates(
    candidates: List[Dict[str, Any]], iou_threshold: float
) -> Tuple[List[Dict[str, Any]], int]:
    """
    Step 7: Suppress overlapping candidates across red/orange/unknown masks
    and assign deterministic IDs (APPLE #1, ORANGE #1, UNKNOWN #1).
    """
    if not candidates:
        return [], 0

    max_area = max(c["area"] for c in candidates) or 1
    ranked = sorted(
        candidates,
        key=lambda c: (
            (0 if c["category"] == "UNKNOWN" else 30)
            + c["match_score"] * 0.65
            + (c["area"] / max_area) * 35.0
        ),
        reverse=True,
    )

    kept: List[Dict[str, Any]] = []
    removed = 0
    for cand in ranked:
        duplicate = False
        cand_mask = cand.get("mask")
        for existing in kept:
            iou, containment = compute_iou_and_containment(cand["bbox"], existing["bbox"])
            if iou == 0.0 and containment == 0.0:
                continue
            ex_mask = existing.get("mask")
            if cand_mask is not None and ex_mask is not None:
                inter_px = float((cand_mask > 0 & (ex_mask > 0)).sum()) if False else float(((cand_mask > 0) & (ex_mask > 0)).sum())
                min_px = float(min((cand_mask > 0).sum(), (ex_mask > 0).sum()))
                pixel_overlap = inter_px / min_px if min_px > 0 else 0.0
                if pixel_overlap < 0.12:
                    continue
                if iou >= iou_threshold or containment >= 0.48 or pixel_overlap >= 0.35:
                    duplicate = True
                    break
            elif iou >= iou_threshold or containment >= 0.48:
                duplicate = True
                break
        if duplicate:
            removed += 1
        else:
            kept.append(cand)

    kept.sort(key=lambda c: (c["bbox"][1] // 40, c["bbox"][0]))

    counters = {"APPLE": 0, "ORANGE": 0, "UNKNOWN": 0}
    for item in kept:
        cat = item["category"]
        counters[cat] += 1
        item["id"] = f"{cat} #{counters[cat]}"

    return kept, removed
