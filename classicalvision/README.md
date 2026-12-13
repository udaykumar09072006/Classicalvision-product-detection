# ClassicalVision – Training-Free Product Detection

Lightweight factory product identification using traditional computer vision (OpenCV + NumPy + Streamlit). Built for zero-dataset, zero-training conveyor inspection where a new product line arrives with no labeled training set and no pretrained neural detectors allowed.

## Why Classical Computer Vision Instead of Pretrained Deep Learning?

1. **Zero Training Data & Instant Deployment**: New factory SKUs arrive without bounding-box datasets or GPU training time. Handcrafted HSV + geometric thresholds can be calibrated in minutes.
2. **Edge-Device Efficiency**: Runs strictly on CPU with deterministic NumPy/OpenCV vector operations in tens of milliseconds—no GPU, no PyTorch/ONNX runtime, no internet connectivity.
3. **Full Interpretability & Auditability**: Every detection includes exact pixel area, circularity, solidity, mean HSV color, and the human-readable rule that classified it as `APPLE`, `ORANGE`, or `UNKNOWN`.

## Features

- **7-Step Classical Detection Pipeline**:
  1. **Image Preprocessing**: Aspect-ratio-preserving resize, percentile contrast normalization, Gaussian blur, and BGR-to-HSV conversion.
  2. **Color Segmentation**: Dual-range wrap-around Red HSV mask (`H <= 9` or `H >= 162`), dedicated Orange HSV mask (`10 <= H <= 24`), and border-estimated background subtraction for non-target `UNKNOWN` products.
  3. **Morphological Processing**: Resolution-scaled elliptical opening, closing, and border flood-fill hole filling to close stem dimples and specular glare.
  4. **Contour Geometry**: External contour extraction, area filtering, perimeter, circularity `4πA/P²`, aspect ratio, and convex hull solidity `A / A_hull`.
  5. **Touching Object Separation**: Conditional Euclidean Distance Transform + local maxima + saddle-depth validation + OpenCV Watershed splitting triggered only when component geometry indicates touching items.
  6. **Rule-Based Classification**: Handcrafted HSV means, red/orange pixel ratios, Laplacian texture variation, and shape plausibility scoring (`Rule-Based Match Score 0-100`).
  7. **IoU Duplicate Removal**: Bounding-box IoU and containment suppression ensuring one physical object receives exactly one detection ID (`APPLE #1`, `ORANGE #1`, `UNKNOWN #1`).
- **Interactive Streamlit & Web Dashboard**: Upload JPG/PNG, capture via webcam, tune thresholds live, inspect intermediate masks, and export PNG, JSON, and CSV.

## Project Architecture

```
classicalvision/
├── app.py                     # Streamlit inspection dashboard
├── main.py                    # CLI & core pipeline orchestrator
├── requirements.txt           # Python dependencies
├── detection/
│   ├── segmentation.py        # Dual-range Red, Orange, & Unknown HSV masks + morphology
│   ├── contours.py            # Contour filtering & geometric shape descriptors
│   ├── watershed.py           # Distance transform & conditional Watershed splitting
│   ├── classification.py      # Transparent rule-based product classifier
│   └── duplicate_removal.py   # Bounding-box IoU duplicate suppression
├── processing/
│   ├── preprocessing.py       # Resize, contrast normalization, Gaussian blur, HSV
│   └── features.py            # Mean HSV, pixel ratios, Laplacian texture std-dev
├── visualization/
│   └── annotations.py         # Color-coded boxes (Red/Orange/Yellow) & labels
├── utils/
│   ├── config.py              # Configurable thresholds dataclass
│   └── export.py              # JSON & CSV serialization
├── samples/                   # Test images (separated, touching, unknowns, shadows)
└── output/                    # CLI generated outputs
```

## Installation & Running (Python / Streamlit)

```bash
cd classicalvision
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Run Streamlit dashboard
streamlit run app.py

# Or run headless CLI on the sample image
python main.py --image samples/test_image.jpg --out-dir output
```

## Adapting Thresholds for a New Product Tomorrow

Suppose tomorrow's conveyor carries **green limes** and **yellow lemons** instead of red apples and oranges:
1. Measure sample hue range in OpenCV HSV (`H ∈ [0, 179]`): green limes sit near `H ∈ [35, 78]`, yellow lemons near `H ∈ [22, 34]`.
2. Update `PipelineConfig` (or the UI sliders) with the new Hue/Saturation bounds.
3. For elongated products (e.g., cucumbers or bottles), raise `max_aspect_ratio` (e.g. `4.5`) and lower `min_circularity` (e.g. `0.22`).

## Testing Scenarios & Known Limitations

Tested across:
1. Clearly separated red apples and oranges
2. Touching same-class and cross-class fruit pairs (Watershed split)
3. Varied sizes, uneven spacing, and non-target objects (yellow lemon, blue ceramic cup -> `UNKNOWN`)
4. Angled side lighting, cast shadows, and partial edge occlusion

**Honest Limitations**:
- Heavy occlusion (>50% overlap) can merge distance-transform peaks into one basin.
- Strong warm/amber factory lighting shifts red hues toward orange unless white-balanced.
- Conveyor backgrounds sharing red or orange hues require camera framing or static background subtraction.

## Recording a Short Demo Video

1. Launch the dashboard and select **Separated Produce Line** -> click **Process Image** -> inspect stats & table.
2. Switch to **Touching Fruit Clusters** -> open the **Distance & Watershed** view tab to show Euclidean peaks splitting touching pairs.
3. Switch to **Mixed & Unknowns** -> show the yellow lemon and blue cup flagged cleanly as `UNKNOWN #1` and `UNKNOWN #2`.
4. Adjust a Red Hue / Min Circularity slider live and export PNG, JSON, and CSV.
