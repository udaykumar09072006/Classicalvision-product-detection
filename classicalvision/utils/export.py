import csv
import io
import json
from typing import Any, Dict, List


def detections_to_json(
    detections: List[Dict[str, Any]],
    counts: Dict[str, int],
    processing_info: Dict[str, Any],
) -> str:
    """Serialize detection results and processing metadata to JSON."""
    payload = {
        "summary": counts,
        "processing_info": processing_info,
        "detections": detections,
    }
    return json.dumps(payload, indent=2)


def detections_to_csv(detections: List[Dict[str, Any]]) -> str:
    """Serialize detection summary rows to CSV."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "ID",
            "Category",
            "X",
            "Y",
            "Width",
            "Height",
            "Area_px",
            "Circularity",
            "Solidity",
            "Aspect_Ratio",
            "Color_Score",
            "Rule_Based_Match_Score",
            "Watershed_Split",
        ]
    )
    for d in detections:
        x, y, w, h = d["bbox"]
        writer.writerow(
            [
                d["id"],
                d["category"],
                x,
                y,
                w,
                h,
                d["area"],
                round(d["circularity"], 3),
                round(d["solidity"], 3),
                round(d["aspect_ratio"], 3),
                d["color_score"],
                d["match_score"],
                d["watershed_split"],
            ]
        )
    return output.getvalue()
