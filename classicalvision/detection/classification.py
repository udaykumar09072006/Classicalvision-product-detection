from typing import Any, Dict

from utils.config import PipelineConfig


def _clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def _circular_hue_distance(h1: float, h2: float, period: float = 180.0) -> float:
    d = abs(h1 - h2)
    return min(d, period - d)


def classify_candidate(
    candidate: Dict[str, Any], features: Dict[str, float], config: PipelineConfig
) -> Dict[str, Any]:
    """
    Step 6b: Transparent rule-based product classifier.
    Produces a Rule-Based Match Score (0-100), never an ML probability.
    Uncertain or non-target objects are classified as UNKNOWN.
    """
    circ = candidate["circularity"]
    sol = candidate["solidity"]
    aspect = candidate["aspect_ratio"]

    circ_norm = _clamp01((circ - 0.35) / 0.55)
    sol_norm = _clamp01((sol - 0.65) / 0.32)
    aspect_norm = _clamp01(1.0 - max(0.0, aspect - 1.1) / 1.1)
    shape_score = int(round((circ_norm * 0.4 + sol_norm * 0.4 + aspect_norm * 0.2) * 100))

    shape_plausible = (
        circ >= config.min_circularity
        and sol >= config.min_solidity
        and aspect <= config.max_aspect_ratio
    )

    mean_h = features["mean_h"]
    mean_s = features["mean_s"]
    red_pct = features["red_pixel_pct"]
    orange_pct = features["orange_pixel_pct"]

    # Red score
    red_hue_dist = _circular_hue_distance(mean_h, 0.0, 180.0)
    red_hue_aff = _clamp01(1.0 - max(0.0, red_hue_dist - 6.0) / 18.0)
    red_sat = _clamp01((mean_s - 50.0) / 130.0)
    red_dom = _clamp01(red_pct / 0.72)
    red_color_score = int(round((red_dom * 0.58 + red_hue_aff * 0.27 + red_sat * 0.15) * 100))

    # Orange score
    orange_center = (config.orange_hue_min + config.orange_hue_max) * 0.5
    orange_hue_dist = abs(mean_h - orange_center)
    orange_hue_aff = _clamp01(1.0 - max(0.0, orange_hue_dist - 4.0) / 12.0)
    orange_sat = _clamp01((mean_s - 65.0) / 135.0)
    orange_dom = _clamp01(orange_pct / 0.78)
    orange_color_score = int(
        round((orange_dom * 0.58 + orange_hue_aff * 0.27 + orange_sat * 0.15) * 100)
    )

    min_pct = config.min_color_pct_for_class
    apple_ok = (
        shape_plausible
        and red_pct >= min_pct
        and red_pct > orange_pct * 1.15
        and red_color_score >= 42
    )
    orange_ok = (
        shape_plausible
        and orange_pct >= min_pct
        and orange_pct > red_pct * 1.15
        and orange_color_score >= 42
    )

    if apple_ok and (not orange_ok or red_color_score >= orange_color_score):
        match_score = int(round(red_color_score * 0.68 + shape_score * 0.32))
        if match_score >= config.min_match_score:
            return {
                "category": "APPLE",
                "color_score": red_color_score,
                "shape_score": shape_score,
                "match_score": match_score,
                "decision_rule": f"Red {red_pct*100:.0f}% >= {min_pct*100:.0f}%, circularity {circ:.2f}, solidity {sol:.2f}",
            }

    if orange_ok:
        match_score = int(round(orange_color_score * 0.68 + shape_score * 0.32))
        if match_score >= config.min_match_score:
            return {
                "category": "ORANGE",
                "color_score": orange_color_score,
                "shape_score": shape_score,
                "match_score": match_score,
                "decision_rule": f"Orange {orange_pct*100:.0f}% >= {min_pct*100:.0f}%, circularity {circ:.2f}, solidity {sol:.2f}",
            }

    unknown_score = int(round(shape_score * 0.55 + _clamp01(mean_s / 160.0) * 45.0))
    return {
        "category": "UNKNOWN",
        "color_score": max(red_color_score, orange_color_score),
        "shape_score": shape_score,
        "match_score": unknown_score,
        "decision_rule": f"Non-target HSV profile (Red {red_pct*100:.0f}%, Orange {orange_pct*100:.0f}%, Mean H {mean_h:.0f})",
    }
