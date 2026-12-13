from typing import Any, Dict, List

import cv2
import numpy as np

# BGR colors for OpenCV drawing
CATEGORY_BGR = {
    "APPLE": (38, 38, 220),     # Red
    "ORANGE": (12, 88, 234),    # Orange
    "UNKNOWN": (8, 179, 234),   # Yellow
}

CATEGORY_TEXT_BGR = {
    "APPLE": (255, 255, 255),
    "ORANGE": (255, 255, 255),
    "UNKNOWN": (15, 23, 42),
}


def draw_detections(
    bgr_image: np.ndarray, detections: List[Dict[str, Any]]
) -> np.ndarray:
    """Draw color-coded bounding boxes and labels directly above each detected object."""
    annotated = bgr_image.copy()
    h, w = annotated.shape[:2]
    scale = max(1.0, min(w, h) / 540.0)
    thickness = max(2, int(round(2.5 * scale)))
    font_scale = max(0.55, 0.55 * scale)
    font = cv2.FONT_HERSHEY_SIMPLEX

    for det in detections:
        x, y, bw, bh = det["bbox"]
        cat = det["category"]
        box_color = CATEGORY_BGR[cat]
        text_color = CATEGORY_TEXT_BGR[cat]

        cv2.rectangle(annotated, (x, y), (x + bw, y + bh), box_color, thickness)

        label = det["id"]
        (tw, th), baseline = cv2.getTextSize(label, font, font_scale, max(1, thickness - 1))
        pad_x = int(round(6 * scale))
        pad_y = int(round(4 * scale))
        label_w = tw + pad_x * 2
        label_h = th + pad_y * 2

        lx = max(0, min(w - label_w, x))
        ly = y - label_h - 2 if y - label_h - 2 >= 0 else y + 2

        cv2.rectangle(annotated, (lx, ly), (lx + label_w, ly + label_h), box_color, -1)
        cv2.putText(
            annotated,
            label,
            (lx + pad_x, ly + pad_y + th - baseline // 2),
            font,
            font_scale,
            text_color,
            max(1, thickness - 1),
            cv2.LINE_AA,
        )

    return annotated
