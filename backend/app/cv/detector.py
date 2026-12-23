"""
Vehicle Detection Module using YOLOv8 with graceful fallback.
Counts cars, buses, vans, and motorcycles with explicit data provenance labels.
"""

import os
import cv2
import numpy as np
from typing import List, Dict, Any, Tuple
from app.config import settings

class VehicleDetector:
    def __init__(self):
        self.model = None
        self.is_yolo_loaded = False
        self.init_error = None
        self._try_load_yolo()

        # COCO class IDs for vehicles: 2: car, 3: motorcycle, 5: bus, 7: truck
        self.vehicle_classes = {
            2: "car",
            3: "motorcycle",
            5: "bus",
            7: "truck"
        }

    def _try_load_yolo(self):
        try:
            from ultralytics import YOLO
            # Load nano model
            self.model = YOLO(settings.YOLO_MODEL_NAME)
            self.is_yolo_loaded = True
        except Exception as e:
            self.is_yolo_loaded = False
            self.init_error = str(e)

    def detect(
        self,
        frame: np.ndarray,
        conf_thresh: float = 0.35,
        allow_fallback: bool = True,
    ) -> Tuple[List[Dict[str, Any]], str]:
        """
        Runs detection on an OpenCV frame (BGR numpy array).
        Returns list of detections and data source provenance string.
        When allow_fallback=False (live USB webcam), never returns simulated detections.
        """
        detections: List[Dict[str, Any]] = []

        if self.is_yolo_loaded and self.model is not None:
            try:
                results = self.model(frame, verbose=False, conf=conf_thresh)
                for r in results:
                    boxes = r.boxes
                    for box in boxes:
                        cls_id = int(box.cls[0].item())
                        if cls_id in self.vehicle_classes:
                            x1, y1, x2, y2 = box.xyxy[0].tolist()
                            conf = float(box.conf[0].item())
                            detections.append({
                                "bbox": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                                "class_name": self.vehicle_classes[cls_id],
                                "confidence": round(conf, 3),
                                "provenance": "YOLO_INFERENCE"
                            })
                return detections, "REAL_YOLO_MODEL"
            except Exception as e:
                if not allow_fallback:
                    return [], f"YOLO_ERROR: {e}"

        if not allow_fallback:
            return [], "YOLO_NOT_LOADED"

        # Fallback simulated / OpenCV contour detection (sample/demo mode only)
        h, w = frame.shape[:2]
        sim_detections = self._generate_simulated_detections(w, h)
        return sim_detections, "SIMULATED_CV_FALLBACK"

    def _generate_simulated_detections(self, width: int, height: int) -> List[Dict[str, Any]]:
        """
        Fallback detector when YOLO model weights are unavailable.
        Generates realistic vehicle bounding boxes on video frame.
        """
        import time
        t = time.time()
        detections = []
        
        # 3 lanes of simulated traffic
        lanes_x = [int(width * 0.28), int(width * 0.48), int(width * 0.68)]
        for lane_idx, lx in enumerate(lanes_x):
            # Deterministic moving box based on timestamp
            offset = int((t * 90 + lane_idx * 160) % (height + 120)) - 80
            if 0 <= offset <= height - 80:
                bw = int(width * 0.12)
                bh = int(height * 0.15)
                v_class = "bus" if lane_idx == 0 else "car"
                detections.append({
                    "bbox": [lx, offset, lx + bw, offset + bh],
                    "class_name": v_class,
                    "confidence": 0.88,
                    "provenance": "SIMULATED_DETECTION"
                })
        return detections

detector = VehicleDetector()
