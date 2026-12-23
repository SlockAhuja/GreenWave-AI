import os
import cv2
import shutil
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from typing import Dict, List, Optional
from pathlib import Path
from app.config import settings
from app.cv.detector import detector
from app.cv.tracker import VehicleTracker
from app.cv.violation_detector import violation_monitor
from app.cv.uadetrac_loader import uadetrac_loader
from app.cv.webcam_manager import webcam_manager

router = APIRouter(prefix="", tags=["Computer Vision & Video Feed"])

tracker = VehicleTracker()

@router.get("/dataset/uadetrac/info")
def get_uadetrac_info():
    return uadetrac_loader.get_dataset_info()

@router.get("/video/sample")
def get_sample_video():
    video_path = uadetrac_loader.ensure_sample_video_exists()
    return FileResponse(video_path, media_type="video/mp4")

@router.post("/video/upload")
async def upload_video(file: UploadFile = File(...)):
    safe_name = Path(file.filename or "upload.mp4").name
    if not safe_name.lower().endswith(('.mp4', '.avi', '.mov', '.mkv')):
        raise HTTPException(status_code=400, detail="Invalid video format. Supported: MP4, AVI, MOV, MKV")

    dest_path = settings.UPLOAD_DIR / f"user_{safe_name}"
    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Analyze first 50 frames to extract vehicle counts and metrics
    cap = cv2.VideoCapture(str(dest_path))
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    detected_samples = []
    frames_checked = 0
    while cap.isOpened() and frames_checked < 30:
        ret, frame = cap.read()
        if not ret:
            break
        dets, prov = detector.detect(frame)
        tracks = tracker.update(dets, frames_checked, fps=fps)
        if frames_checked % 5 == 0:
            detected_samples.append({
                "frame": frames_checked,
                "detections_count": len(dets),
                "active_tracks": len(tracks)
            })
        frames_checked += 1
    cap.release()

    return {
        "filename": file.filename,
        "status": "PROCESSED",
        "video_properties": {
            "total_frames": frame_count,
            "fps": fps,
            "resolution": f"{width}x{height}",
        },
        "cv_engine": "YOLOv8" if detector.is_yolo_loaded else "SIMULATED_CV_FALLBACK",
        "total_vehicles_counted": tracker.total_counted,
        "class_breakdown": tracker.class_counts,
        "sample_detections": detected_samples,
        "message": "Video uploaded and analyzed successfully. Tracking is active."
    }

def _generate_annotated_stream(video_path: str):
    cap = cv2.VideoCapture(video_path)
    frame_idx = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ret, frame = cap.read()
            if not ret:
                break
        
        frame_idx += 1
        dets, prov = detector.detect(frame)
        tracks = tracker.update(dets, frame_idx)

        # Draw overlays
        for t in tracks:
            bx = [int(v) for v in t.bbox]
            cv2.rectangle(frame, (bx[0], bx[1]), (bx[2], bx[3]), (0, 220, 100), 2)
            cv2.putText(
                frame,
                f"ID {t.track_id} {t.class_name}",
                (bx[0], max(15, bx[1] - 5)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.4,
                (0, 255, 120),
                1
            )

        # Draw Stop Line
        cv2.line(frame, (80, 260), (560, 260), (0, 0, 255), 2)
        cv2.putText(frame, "STOP LINE (ACTIVE MONITOR)", (90, 250), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 0, 255), 1)

        # Encode frame as JPEG
        ret_enc, buffer = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), 65])
        if ret_enc:
            frame_bytes = buffer.tobytes()
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

@router.get("/video/stream_feed")
def stream_video_feed():
    video_path = uadetrac_loader.ensure_sample_video_exists()
    return StreamingResponse(
        _generate_annotated_stream(video_path),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@router.get("/cv/status")
def get_cv_status():
    return {
        "model_loaded": detector.is_yolo_loaded,
        "cv_backend": "YOLOv8 nano (PyTorch)" if detector.is_yolo_loaded else "Simulated CV Fallback",
        "device": "CPU / Direct",
        "model_name": settings.YOLO_MODEL_NAME
    }


class CameraSelectRequest(BaseModel):
    index: int
    camera_name: Optional[str] = None
    device_type: Optional[str] = None


class CameraAuthRequest(BaseModel):
    authorized: bool


class RoiConfigRequest(BaseModel):
    mode: str = "CUSTOM_ROI"
    is_calibrated: bool = True
    road_distance_m: Optional[float] = None
    meters_per_pixel: Optional[float] = None
    zones: Dict[str, List[List[float]]]


@router.post("/cv/webcam/authorize")
def authorize_webcam(req: CameraAuthRequest):
    return webcam_manager.set_authorization(req.authorized)


@router.get("/cv/webcam/devices")
def list_webcam_devices():
    if not webcam_manager.authorized:
        return {"authorized": False, "active_index": webcam_manager.active_index, "devices": []}
    return {
        "authorized": True,
        "active_index": webcam_manager.active_index,
        "selected_camera_name": webcam_manager.selected_camera_name,
        "devices": webcam_manager.enumerate_cameras(max_index=5),
    }


@router.post("/cv/webcam/select")
def select_webcam(req: CameraSelectRequest):
    return webcam_manager.select_camera(req.index, req.camera_name, req.device_type)


@router.post("/cv/webcam/start")
def start_webcam_monitoring():
    return webcam_manager.start_monitoring()


@router.post("/cv/webcam/stop")
def stop_webcam_monitoring():
    return webcam_manager.stop_monitoring()


@router.get("/cv/webcam/preview/{index}")
def stream_single_camera_preview(index: int):
    if not webcam_manager.authorized:
        raise HTTPException(status_code=403, detail="Camera permission required")
    return StreamingResponse(
        webcam_manager.generate_preview_mjpeg(index),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@router.get("/cv/webcam/live")
def stream_live_webcam():
    return StreamingResponse(
        webcam_manager.generate_live_mjpeg(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@router.get("/cv/webcam/metrics")
def get_live_webcam_metrics():
    return webcam_manager.get_state()


@router.get("/cv/roi")
def get_roi_calibration():
    return webcam_manager.get_roi_config()


@router.post("/cv/roi")
def save_roi_calibration(req: RoiConfigRequest):
    return webcam_manager.save_roi_config(req.model_dump())

