import cv2
import numpy as np
from PIL import Image
import streamlit as st

from main import run_pipeline
from utils.config import PipelineConfig
from utils.export import detections_to_csv, detections_to_json


st.set_page_config(
    page_title="ClassicalVision – Training-Free Product Detection",
    layout="wide",
)

st.title("ClassicalVision – Training-Free Product Detection")
st.caption("Lightweight product identification using traditional computer vision.")

with st.sidebar:
    st.header("Pipeline Parameters")
    max_dim = st.slider("Max Resize Dimension (px)", 400, 1024, 720, 32)
    normalize = st.checkbox("Contrast Normalization", value=True)
    blur_k = st.select_slider("Gaussian Kernel", options=[3, 5, 7], value=5)

    st.subheader("Red Apple HSV (OpenCV 0-179)")
    red_low = st.slider("Red Low Hue Max", 3, 16, 9)
    red_high = st.slider("Red High Hue Min", 145, 176, 162)
    red_sat = st.slider("Red Min Saturation", 30, 160, 75)

    st.subheader("Orange HSV (OpenCV 0-179)")
    ora_min = st.slider("Orange Hue Min", 5, 18, 10)
    ora_max = st.slider("Orange Hue Max", 16, 32, 24)
    ora_sat = st.slider("Orange Min Saturation", 40, 180, 95)

    st.subheader("Geometry & Watershed")
    min_circ = st.slider("Min Circularity", 0.15, 0.85, 0.38, 0.02)
    min_sol = st.slider("Min Solidity", 0.40, 0.92, 0.68, 0.02)
    use_ws = st.checkbox("Watershed Touching Separation", value=True)
    detect_unk = st.checkbox("Detect Unknown Objects", value=True)
    iou_thresh = st.slider("Duplicate IoU Threshold", 0.10, 0.75, 0.32, 0.02)

config = PipelineConfig(
    max_dimension=max_dim,
    normalize_contrast=normalize,
    blur_kernel_size=blur_k,
    red_hue_low_max=red_low,
    red_hue_high_min=red_high,
    red_sat_min=red_sat,
    orange_hue_min=ora_min,
    orange_hue_max=ora_max,
    orange_sat_min=ora_sat,
    min_circularity=min_circ,
    min_solidity=min_sol,
    enable_watershed=use_ws,
    detect_unknowns=detect_unk,
    iou_threshold=iou_thresh,
)

input_mode = st.radio(
    "Input Source",
    options=["Upload Image (JPG/PNG)", "Webcam Capture", "Sample Test Image"],
    horizontal=True,
)

bgr_input = None
if input_mode == "Upload Image (JPG/PNG)":
    uploaded = st.file_uploader("Upload product image", type=["jpg", "jpeg", "png"])
    if uploaded is not None:
        pil_img = Image.open(uploaded).convert("RGB")
        bgr_input = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
elif input_mode == "Webcam Capture":
    cam_file = st.camera_input("Capture frame from webcam")
    if cam_file is not None:
        pil_img = Image.open(cam_file).convert("RGB")
        bgr_input = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
else:
    bgr_input = cv2.imread("samples/test_image.jpg")

if bgr_input is None:
    st.info("Select a sample image, upload a JPG/PNG, or capture from webcam to begin.")
    st.stop()

orig_rgb = cv2.cvtColor(bgr_input, cv2.COLOR_BGR2RGB)
process_clicked = st.button("Process Image", type="primary")

if process_clicked or "last_result" not in st.session_state:
    st.session_state["last_result"] = run_pipeline(bgr_input, config)

res = st.session_state["last_result"]
counts = res["counts"]
info = res["processing_info"]

c1, c2, c3, c4 = st.columns(4)
c1.metric("Total Detected Objects", counts["total"])
c2.metric("Total Apples", counts["apples"])
c3.metric("Total Oranges", counts["oranges"])
c4.metric("Unknown Objects", counts["unknowns"])

col_left, col_right = st.columns(2)
with col_left:
    st.subheader("Original Image")
    st.image(orig_rgb, use_container_width=True)
with col_right:
    st.subheader("Processed & Annotated Image")
    annotated_rgb = cv2.cvtColor(res["annotated_bgr"], cv2.COLOR_BGR2RGB)
    st.image(annotated_rgb, use_container_width=True)

st.subheader("Detection Details Table")
st.caption("Match Score is a transparent rule-based heuristic (0-100), not an ML probability.")
table_rows = [
    {
        "ID": d["id"],
        "Category": d["category"],
        "Area": d["area"],
        "Circularity": round(d["circularity"], 3),
        "Match Score": d["match_score"],
    }
    for d in res["detections"]
]
st.dataframe(table_rows, use_container_width=True)

st.subheader("Processing Information")
p1, p2, p3, p4 = st.columns(4)
p1.metric("Dimensions", info["original_dimensions"])
p2.metric("Processing Time", f"{info['processing_time_ms']} ms")
p3.metric("Contours Considered", info["contours_considered"])
p4.metric("Final Detections", info["final_detections"])

st.subheader("Download Options")
d1, d2, d3 = st.columns(3)
_, png_bytes = cv2.imencode(".png", res["annotated_bgr"])
d1.download_button(
    "Download Annotated PNG",
    data=png_bytes.tobytes(),
    file_name="classicalvision_annotated.png",
    mime="image/png",
)
d2.download_button(
    "Download JSON",
    data=detections_to_json(res["detections"], counts, info),
    file_name="classicalvision_detections.json",
    mime="application/json",
)
d3.download_button(
    "Download CSV",
    data=detections_to_csv(res["detections"]),
    file_name="classicalvision_summary.csv",
    mime="text/csv",
)
