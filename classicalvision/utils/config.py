from dataclasses import dataclass


@dataclass
class PipelineConfig:
    """Configurable thresholds for classical product detection (OpenCV HSV scale)."""

    # Step 1: Preprocessing
    max_dimension: int = 720
    blur_kernel_size: int = 5
    normalize_contrast: bool = True

    # Step 2: HSV Color Segmentation (H: 0-179, S: 0-255, V: 0-255)
    red_hue_low_max: int = 9
    red_hue_high_min: int = 162
    red_sat_min: int = 82
    red_val_min: int = 45

    orange_hue_min: int = 11
    orange_hue_max: int = 22
    orange_sat_min: int = 120
    orange_val_min: int = 100

    detect_unknowns: bool = True
    unknown_sat_min: int = 100
    unknown_bg_diff_min: int = 46

    # Step 3: Morphological Processing
    morph_open_radius: int = 3
    morph_close_radius: int = 6
    extra_dilate_passes: int = 0
    extra_erode_passes: int = 0

    # Step 4: Contour Filtering
    min_area_ratio: float = 0.0055
    max_area_ratio: float = 0.35
    min_circularity: float = 0.38
    min_solidity: float = 0.68
    max_aspect_ratio: float = 2.25

    # Step 5: Watershed Separation
    enable_watershed: bool = True
    watershed_peak_ratio: float = 0.48
    watershed_min_peak_dist_ratio: float = 0.72
    watershed_saddle_ratio: float = 0.87

    # Step 6: Rule-Based Classification
    min_color_pct_for_class: float = 0.30
    min_match_score: int = 48

    # Step 7: Duplicate Suppression
    iou_threshold: float = 0.32
