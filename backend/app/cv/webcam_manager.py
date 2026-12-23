"""
GreenWave AI — Single Shared USB Webcam Manager, Auto-Zone Segmentation & Tracker.
- Never activates a camera without explicit user authorization + selection.
- Distinguishes External USB webcams from Integrated and Virtual cameras (Windows PnP + OpenCV).
- Never silently switches to another camera if the selected camera disconnects.
- Uses automatic full-frame 3-zone segmentation by default (no manual ROI drawing required).
"""

import json
import subprocess
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from app.config import settings
from app.cv.detector import detector
from app.cv.tracker import VehicleTracker

ROI_FILE = settings.DATA_DIR / "roi_calibration.json"
CAMERA_CONFIG_FILE = settings.DATA_DIR / "camera_config.json"

DEFAULT_AUTO_ZONES: Dict[str, List[List[float]]] = {
    "intersection_1": [[0.02, 0.08], [0.32, 0.08], [0.32, 0.92], [0.02, 0.92]],
    "connecting_road": [[0.32, 0.08], [0.68, 0.08], [0.68, 0.92], [0.32, 0.92]],
    "intersection_2": [[0.68, 0.08], [0.98, 0.08], [0.98, 0.92], [0.68, 0.92]],
}

DEFAULT_ROI_CONFIG: Dict[str, Any] = {
    "mode": "AUTO_FULL_FRAME",
    "is_calibrated": False,
    "road_distance_m": None,
    "meters_per_pixel": None,
    "zones": DEFAULT_AUTO_ZONES,
}


def _classify_camera_name(name: str) -> str:
    low = name.lower()
    if any(k in low for k in ("transcreen", "virtual", "obs", "snap", "remote desktop")):
        return "VIRTUAL"
    if any(k in low for k in ("integrated", "built-in", "internal", "laptop", "facetime")):
        return "INTEGRATED"
    return "EXTERNAL_USB"


def _get_windows_camera_names() -> List[Dict[str, str]]:
    """Query Windows PnP Camera/Image devices without inventing names."""
    try:
        cmd = (
            "Get-PnpDevice -Class Camera,Image -Status OK -ErrorAction SilentlyContinue "
            "| Select-Object FriendlyName, InstanceId | ConvertTo-Json -Compress"
        )
        out = subprocess.check_output(
            ["powershell", "-NoProfile", "-Command", cmd],
            timeout=3,
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
        if not out:
            return []
        parsed = json.loads(out)
        if isinstance(parsed, dict):
            parsed = [parsed]
        return [
            {
                "name": str(d.get("FriendlyName") or "Unknown Camera"),
                "instance_id": str(d.get("InstanceId") or ""),
                "device_type": _classify_camera_name(str(d.get("FriendlyName") or "")),
            }
            for d in parsed
        ]
    except Exception:
        return []


class WebcamManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.authorized: bool = False
        self.monitoring_active: bool = False
        self.active_index: Optional[int] = None
        self.selected_camera_name: Optional[str] = None
        self.selected_device_type: Optional[str] = None

        self.cap: Optional[cv2.VideoCapture] = None
        self.camera_connected: bool = False
        self.last_error: Optional[str] = None
        self.resolution: str = "unknown"
        self.fps: float = 0.0
        self.frame_idx: int = 0
        self.tracker = VehicleTracker(max_missed_frames=12, iou_threshold=0.28)
        self.roi_config: Dict[str, Any] = self._load_roi_config()
        self.optimization_strategy: str = "PREDICTIVE_GREEN_WAVE"
        self._zone_seen_ids: Dict[str, Dict[int, float]] = {
            "intersection_1": {},
            "intersection_2": {},
        }
        self._load_camera_selection()

        self.latest_metrics: Dict[str, Any] = self._empty_metrics()

    def _empty_metrics(self) -> Dict[str, Any]:
        return {
            "authorized": self.authorized,
            "monitoring_active": self.monitoring_active,
            "camera_connected": False,
            "active_index": self.active_index,
            "selected_camera_name": self.selected_camera_name,
            "selected_device_type": self.selected_device_type,
            "resolution": self.resolution,
            "fps": 0.0,
            "provenance": "WAITING_FOR_AUTHORIZATION" if not self.authorized else "DETECTION_STOPPED",
            "vehicle_detection_count": 0,
            "class_counts": {"car": 0, "motorcycle": 0, "bus": 0, "truck": 0},
            "intersection_1_count": 0,
            "connecting_road_count": 0,
            "intersection_2_count": 0,
            "total_active_vehicles": 0,
            "queue_length": 0,
            "traffic_density": 0.0,
            "dominant_direction": "UNKNOWN",
            "predicted_arrival_s": None,
            "arrival_status": "NOT_CALIBRATED",
            "greenwave_status": "IDLE",
            "optimization_strategy": "PREDICTIVE_GREEN_WAVE",
            "decision_reason": "Waiting for live camera detections.",
            "recommended_i1": "H1_GREEN",
            "recommended_i2": "H1_GREEN",
            "recommended_g1_ms": 8000,
            "recommended_g2_ms": 8000,
            "intersection_1_metrics": {
                "vehicle_count": 0,
                "queue_length": 0,
                "traffic_density": 0.0,
                "arrival_rate_vpm": 0.0,
                "estimated_wait_s": 0.0,
                "condition": "FREE_FLOW",
            },
            "intersection_2_metrics": {
                "vehicle_count": 0,
                "queue_length": 0,
                "traffic_density": 0.0,
                "arrival_rate_vpm": 0.0,
                "estimated_wait_s": 0.0,
                "condition": "FREE_FLOW",
            },
            "is_calibrated": self.roi_config.get("is_calibrated", False),
            "roi_mode": self.roi_config.get("mode", "AUTO_FULL_FRAME"),
        }

    def _load_camera_selection(self) -> None:
        if CAMERA_CONFIG_FILE.exists():
            try:
                with open(CAMERA_CONFIG_FILE, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
                self.active_index = cfg.get("active_index")
                self.selected_camera_name = cfg.get("selected_camera_name")
                self.selected_device_type = cfg.get("selected_device_type")
            except Exception:
                pass

    def _save_camera_selection(self) -> None:
        CAMERA_CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(CAMERA_CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "active_index": self.active_index,
                    "selected_camera_name": self.selected_camera_name,
                    "selected_device_type": self.selected_device_type,
                },
                f,
                indent=2,
            )

    def _load_roi_config(self) -> Dict[str, Any]:
        if ROI_FILE.exists():
            try:
                with open(ROI_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if "zones" in data:
                    return data
            except Exception:
                pass
        return json.loads(json.dumps(DEFAULT_ROI_CONFIG))

    def save_roi_config(self, config: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            zones = config.get("zones", DEFAULT_AUTO_ZONES)
            self.roi_config = {
                "mode": config.get("mode", "CUSTOM_ROI"),
                "is_calibrated": bool(config.get("is_calibrated", False)),
                "road_distance_m": config.get("road_distance_m"),
                "meters_per_pixel": config.get("meters_per_pixel"),
                "zones": zones,
            }
            ROI_FILE.parent.mkdir(parents=True, exist_ok=True)
            with open(ROI_FILE, "w", encoding="utf-8") as f:
                json.dump(self.roi_config, f, indent=2)
            self.latest_metrics["is_calibrated"] = self.roi_config["is_calibrated"]
            self.latest_metrics["roi_mode"] = self.roi_config["mode"]
            return self.roi_config

    def get_roi_config(self) -> Dict[str, Any]:
        with self._lock:
            return json.loads(json.dumps(self.roi_config))

    def set_authorization(self, authorized: bool) -> Dict[str, Any]:
        with self._lock:
            self.authorized = bool(authorized)
            if not self.authorized:
                self.monitoring_active = False
                if self.cap is not None:
                    self.cap.release()
                    self.cap = None
                self.camera_connected = False
            self.latest_metrics["authorized"] = self.authorized
            self.latest_metrics["monitoring_active"] = self.monitoring_active
            return self.get_state()

    def start_monitoring(self) -> Dict[str, Any]:
        with self._lock:
            if not self.authorized:
                return {"success": False, "error": "Camera permission required before starting monitoring."}
            if self.active_index is None:
                return {"success": False, "error": "Select a USB webcam first."}
            self.monitoring_active = True
            self._ensure_selected_camera()
            self.latest_metrics["monitoring_active"] = self.monitoring_active
            self.latest_metrics["camera_connected"] = self.camera_connected
            return {"success": True, **self.get_state()}

    def stop_monitoring(self) -> Dict[str, Any]:
        with self._lock:
            self.monitoring_active = False
            if self.cap is not None:
                self.cap.release()
                self.cap = None
            self.camera_connected = False
            self.latest_metrics["monitoring_active"] = False
            self.latest_metrics["camera_connected"] = False
            self.latest_metrics["provenance"] = "DETECTION_STOPPED"
            return self.get_state()

    @staticmethod
    def _open_camera_with_fallback(index: int) -> Optional[cv2.VideoCapture]:
        for backend in (cv2.CAP_DSHOW, cv2.CAP_MSMF, cv2.CAP_ANY):
            cap = cv2.VideoCapture(index, backend)
            if cap is not None and cap.isOpened():
                if index == 0:
                    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
                    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
                ret, frame = cap.read()
                if ret and frame is not None and frame.size > 0:
                    return cap
                cap.release()
            elif cap is not None:
                cap.release()
        return None

    def enumerate_cameras(self, max_index: int = 5) -> List[Dict[str, Any]]:
        """Scan camera indexes and pair with Windows PnP device names without auto-activating."""
        pnp_cams = _get_windows_camera_names()
        devices: List[Dict[str, Any]] = []

        for idx in range(max_index + 1):
            if self.cap is not None and self.cap.isOpened() and idx == self.active_index:
                w = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
                h = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
                pnp = pnp_cams[idx] if idx < len(pnp_cams) else {}
                name = self.selected_camera_name or pnp.get("name") or f"Camera Index {idx}"
                dev_type = self.selected_device_type or pnp.get("device_type") or _classify_camera_name(name)
                devices.append({
                    "index": idx,
                    "name": name,
                    "device_type": dev_type,
                    "resolution": f"{w}x{h}",
                    "active": True,
                    "status": "CONNECTED",
                })
                continue

            cap = self._open_camera_with_fallback(idx)
            if cap is not None:
                w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
                h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
                cap.release()
                pnp = pnp_cams[idx] if idx < len(pnp_cams) else {}
                name = pnp.get("name") or f"Camera Index {idx}"
                dev_type = pnp.get("device_type") or _classify_camera_name(name)
                devices.append({
                    "index": idx,
                    "name": name,
                    "device_type": dev_type,
                    "resolution": f"{w}x{h}",
                    "active": idx == self.active_index,
                    "status": "AVAILABLE",
                })
        return devices

    def select_camera(
        self,
        index: int,
        camera_name: Optional[str] = None,
        device_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            if not self.authorized:
                return {"success": False, "error": "Camera permission required first."}
            if self.cap is not None:
                self.cap.release()
                self.cap = None
            self.active_index = index
            self.selected_camera_name = camera_name or f"Camera Index {index}"
            self.selected_device_type = device_type or _classify_camera_name(self.selected_camera_name)
            self.camera_connected = False
            self.tracker = VehicleTracker(max_missed_frames=12, iou_threshold=0.28)
            self._save_camera_selection()

            cap = self._open_camera_with_fallback(index)
            if cap is None:
                self.last_error = f"Selected camera '{self.selected_camera_name}' (Index {index}) is disconnected"
                self.latest_metrics.update({
                    "active_index": index,
                    "selected_camera_name": self.selected_camera_name,
                    "selected_device_type": self.selected_device_type,
                    "camera_connected": False,
                })
                return {"success": False, "active_index": index, "error": self.last_error}

            self.cap = cap
            self.camera_connected = True
            self.last_error = None
            w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            self.resolution = f"{w}x{h}"
            self.latest_metrics.update({
                "active_index": index,
                "selected_camera_name": self.selected_camera_name,
                "selected_device_type": self.selected_device_type,
                "camera_connected": True,
                "resolution": self.resolution,
            })
            return {
                "success": True,
                "active_index": index,
                "selected_camera_name": self.selected_camera_name,
                "selected_device_type": self.selected_device_type,
                "resolution": self.resolution,
            }

    def _ensure_selected_camera(self) -> bool:
        """Reconnect ONLY to the user-selected camera index; never silently switch."""
        if self.active_index is None:
            self.camera_connected = False
            return False
        if self.cap is not None and self.cap.isOpened():
            return True
        cap = self._open_camera_with_fallback(self.active_index)
        if cap is not None:
            self.cap = cap
            self.camera_connected = True
            self.last_error = None
            w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            self.resolution = f"{w}x{h}"
            return True
        self.camera_connected = False
        self.last_error = f"Selected camera Index {self.active_index} disconnected"
        return False

    def _zone_polygon_px(self, zone_name: str, w: int, h: int) -> np.ndarray:
        pts = self.roi_config.get("zones", DEFAULT_AUTO_ZONES).get(zone_name, [])
        return np.array([[int(p[0] * w), int(p[1] * h)] for p in pts], dtype=np.int32)

    def set_strategy(self, strategy: str) -> str:
        valid = {"FIXED_TIME", "ADAPTIVE_TRAFFIC", "PREDICTIVE_GREEN_WAVE"}
        if strategy not in valid:
            raise ValueError(f"Invalid strategy: {strategy}")
        with self._lock:
            self.optimization_strategy = strategy
            self.latest_metrics["optimization_strategy"] = strategy
            return strategy

    @staticmethod
    def _classify_condition(vehicle_count: int, queue_len: int) -> str:
        if queue_len >= 4 or vehicle_count >= 6:
            return "CONGESTED"
        if queue_len >= 2 or vehicle_count >= 3:
            return "MODERATE"
        return "FREE_FLOW"

    @staticmethod
    def evaluate_zone_metrics(
        tracks: List[Any],
        zones_px: Dict[str, np.ndarray],
        is_calibrated: bool,
        meters_per_pixel: Optional[float],
        road_distance_m: Optional[float],
        strategy: str = "PREDICTIVE_GREEN_WAVE",
        arrival_rates_vpm: Optional[Dict[str, float]] = None,
    ) -> Dict[str, Any]:
        counts = {"intersection_1": 0, "connecting_road": 0, "intersection_2": 0}
        zone_queues = {"intersection_1": 0, "connecting_road": 0, "intersection_2": 0}
        class_counts = {"car": 0, "motorcycle": 0, "bus": 0, "truck": 0}
        stopped_count = 0
        dx_samples: List[float] = []
        connecting_speeds_mps: List[float] = []

        for t in tracks:
            if t.class_name in class_counts:
                class_counts[t.class_name] += 1
            cx, cy = t.centroid
            if t.is_stopped:
                stopped_count += 1
            if len(t.history) >= 2:
                prev_b = t.history[-2]["bbox"]
                prev_cx = (prev_b[0] + prev_b[2]) / 2.0
                dx_samples.append(cx - prev_cx)

            for z_name, poly in zones_px.items():
                if len(poly) >= 3 and cv2.pointPolygonTest(poly, (float(cx), float(cy)), False) >= 0:
                    counts[z_name] += 1
                    if t.is_stopped:
                        zone_queues[z_name] += 1
                    if z_name == "connecting_road" and t.speed_kmh is not None and t.speed_kmh > 1.0:
                        connecting_speeds_mps.append(t.speed_kmh / 3.6)

        total_active = len(tracks)
        zone_total = counts["intersection_1"] + counts["connecting_road"] + counts["intersection_2"]
        density = round(min(1.0, zone_total / 10.0), 2)

        avg_dx = sum(dx_samples) / len(dx_samples) if dx_samples else 0.0
        if avg_dx > 0.8:
            direction = "I1_TO_I2"
        elif avg_dx < -0.8:
            direction = "I2_TO_I1"
        else:
            direction = "STATIONARY_OR_MIXED"

        predicted_arrival_s: Optional[float] = None
        arrival_status = "NOT_CALIBRATED"
        if is_calibrated and road_distance_m and road_distance_m > 0:
            if connecting_speeds_mps:
                avg_speed_mps = sum(connecting_speeds_mps) / len(connecting_speeds_mps)
                predicted_arrival_s = round(road_distance_m / max(0.5, avg_speed_mps), 2)
                arrival_status = "ESTIMATED"
            else:
                arrival_status = "NO_MOVING_PLATOON"

        i1_c = counts["intersection_1"]
        conn_c = counts["connecting_road"]
        i2_c = counts["intersection_2"]
        rates = arrival_rates_vpm or {"intersection_1": 0.0, "intersection_2": 0.0}

        if strategy == "FIXED_TIME":
            greenwave_status = "FIXED_TIME_CYCLE"
            rec_i1, rec_i2 = "H1_GREEN", "H1_GREEN"
            g1_ms, g2_ms = 8000, 8000
            reason = "FIXED_TIME: Equal 8.0s main-road green splits regardless of live detections."
        elif strategy == "ADAPTIVE_TRAFFIC":
            rec_i1 = "H1_GREEN"
            rec_i2 = "H1_GREEN"
            g1_ms = max(4000, min(20000, 6000 + (i1_c + zone_queues["intersection_1"]) * 1500))
            g2_ms = max(4000, min(20000, 6000 + (i2_c + zone_queues["intersection_2"]) * 1500))
            greenwave_status = "ADAPTIVE_SPLIT_ACTIVE"
            reason = f"ADAPTIVE: Scaled green splits to I1={g1_ms/1000:.1f}s (Q={zone_queues['intersection_1']}) and I2={g2_ms/1000:.1f}s (Q={zone_queues['intersection_2']})."
        else:
            # PREDICTIVE_GREEN_WAVE
            if conn_c > 0 and direction == "I1_TO_I2":
                greenwave_status = "PLATOON_PROGRESSION_ACTIVE"
                rec_i1, rec_i2 = "H1_GREEN", "H1_GREEN"
                g1_ms = min(20000, 8000 + i1_c * 1500)
                g2_ms = min(22000, 9000 + (conn_c + i2_c) * 1500)
                reason = f"PREDICTIVE GREEN WAVE: Platoon ({conn_c} veh) moving I1->I2; holding I2 green ({g2_ms/1000:.1f}s) for progression."
            elif i1_c > i2_c + 1:
                greenwave_status = "CLEARING_INTERSECTION_1"
                rec_i1, rec_i2 = "H1_GREEN", "H1_GREEN"
                g1_ms = min(20000, 8000 + i1_c * 1500)
                g2_ms = 8000
                reason = f"PREDICTIVE GREEN WAVE: Higher demand at I1 ({i1_c} veh); extending I1 green to {g1_ms/1000:.1f}s."
            elif i2_c > 0:
                greenwave_status = "SERVING_INTERSECTION_2"
                rec_i1, rec_i2 = "H1_GREEN", "H1_GREEN"
                g1_ms = 7000
                g2_ms = min(20000, 8000 + i2_c * 1500)
                reason = f"PREDICTIVE GREEN WAVE: Serving I2 demand ({i2_c} veh) with {g2_ms/1000:.1f}s green."
            else:
                greenwave_status = "IDLE_BALANCED_WAVE"
                rec_i1, rec_i2 = "H1_GREEN", "H1_GREEN"
                g1_ms, g2_ms = 8000, 8000
                reason = "PREDICTIVE GREEN WAVE: Balanced low traffic; maintaining 8.0s green progression."

        i1_metrics = {
            "vehicle_count": i1_c,
            "queue_length": zone_queues["intersection_1"],
            "traffic_density": round(min(1.0, i1_c / 5.0), 2),
            "arrival_rate_vpm": round(rates.get("intersection_1", 0.0), 1),
            "estimated_wait_s": round(zone_queues["intersection_1"] * 2.5, 1),
            "condition": WebcamManager._classify_condition(i1_c, zone_queues["intersection_1"]),
        }
        i2_metrics = {
            "vehicle_count": i2_c,
            "queue_length": zone_queues["intersection_2"],
            "traffic_density": round(min(1.0, i2_c / 5.0), 2),
            "arrival_rate_vpm": round(rates.get("intersection_2", 0.0), 1),
            "estimated_wait_s": round(zone_queues["intersection_2"] * 2.5, 1),
            "condition": WebcamManager._classify_condition(i2_c, zone_queues["intersection_2"]),
        }

        return {
            "vehicle_detection_count": total_active,
            "class_counts": class_counts,
            "intersection_1_count": i1_c,
            "connecting_road_count": conn_c,
            "intersection_2_count": i2_c,
            "total_active_vehicles": total_active,
            "queue_length": stopped_count,
            "traffic_density": density,
            "dominant_direction": direction,
            "predicted_arrival_s": predicted_arrival_s,
            "arrival_status": arrival_status,
            "greenwave_status": greenwave_status,
            "optimization_strategy": strategy,
            "decision_reason": reason,
            "recommended_i1": rec_i1,
            "recommended_i2": rec_i2,
            "recommended_g1_ms": int(g1_ms),
            "recommended_g2_ms": int(g2_ms),
            "intersection_1_metrics": i1_metrics,
            "intersection_2_metrics": i2_metrics,
        }

    def read_annotated_frame(self) -> Tuple[np.ndarray, Dict[str, Any]]:
        if not self.authorized:
            return self._make_status_frame("Camera Permission Required"), self._empty_metrics()
        if self.active_index is None:
            return self._make_status_frame("Select USB Webcam First"), self._empty_metrics()

        t0 = time.perf_counter()
        with self._lock:
            if not self._ensure_selected_camera() or self.cap is None:
                self.latest_metrics["camera_connected"] = False
                self.latest_metrics["provenance"] = "CAMERA_DISCONNECTED"
                return (
                    self._make_status_frame(
                        f"{self.selected_camera_name or 'Selected Camera'} Disconnected — Retrying..."
                    ),
                    self.latest_metrics,
                )

            ret, frame = self.cap.read()
            if not ret or frame is None or frame.size == 0:
                self.cap.release()
                self.cap = None
                self.camera_connected = False
                self.latest_metrics["camera_connected"] = False
                self.latest_metrics["provenance"] = "CAMERA_DISCONNECTED"
                return (
                    self._make_status_frame(
                        f"{self.selected_camera_name or 'Selected Camera'} Read Failed — Retrying..."
                    ),
                    self.latest_metrics,
                )

        self.camera_connected = True
        h, w = frame.shape[:2]
        self.resolution = f"{w}x{h}"

        # Preview-only when monitoring is stopped
        if not self.monitoring_active:
            cv2.putText(
                frame,
                f"PREVIEW: {self.selected_camera_name} ({self.resolution}) — Click Start Monitoring",
                (12, 26),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.55,
                (56, 189, 248),
                2,
            )
            self.latest_metrics.update({
                "authorized": True,
                "monitoring_active": False,
                "camera_connected": True,
                "active_index": self.active_index,
                "selected_camera_name": self.selected_camera_name,
                "selected_device_type": self.selected_device_type,
                "resolution": self.resolution,
                "provenance": "DETECTION_STOPPED",
            })
            return frame, self.latest_metrics

        self.frame_idx += 1
        # Live USB webcam MUST use real YOLO detections only (never simulated)
        dets, provenance = detector.detect(
            frame,
            conf_thresh=settings.CONFIDENCE_THRESHOLD,
            allow_fallback=False,
        )
        cal_scale = self.roi_config.get("meters_per_pixel")
        tracks = self.tracker.update(
            dets,
            self.frame_idx,
            fps=max(1.0, self.fps or 15.0),
            calibration_scale_m_per_px=cal_scale,
        )

        zones_px = {
            "intersection_1": self._zone_polygon_px("intersection_1", w, h),
            "connecting_road": self._zone_polygon_px("connecting_road", w, h),
            "intersection_2": self._zone_polygon_px("intersection_2", w, h),
        }

        now_ts = time.time()
        for t in tracks:
            cx, cy = t.centroid
            for z_key in ("intersection_1", "intersection_2"):
                poly = zones_px[z_key]
                if len(poly) >= 3 and cv2.pointPolygonTest(poly, (float(cx), float(cy)), False) >= 0:
                    self._zone_seen_ids[z_key][t.track_id] = now_ts
        for z_key in ("intersection_1", "intersection_2"):
            self._zone_seen_ids[z_key] = {
                tid: ts for tid, ts in self._zone_seen_ids[z_key].items() if now_ts - ts <= 60.0
            }
        arrival_rates_vpm = {
            "intersection_1": float(len(self._zone_seen_ids["intersection_1"])),
            "intersection_2": float(len(self._zone_seen_ids["intersection_2"])),
        }

        metrics = self.evaluate_zone_metrics(
            tracks=tracks,
            zones_px=zones_px,
            is_calibrated=bool(self.roi_config.get("is_calibrated", False)),
            meters_per_pixel=cal_scale,
            road_distance_m=self.roi_config.get("road_distance_m"),
            strategy=self.optimization_strategy,
            arrival_rates_vpm=arrival_rates_vpm,
        )

        # Draw subtle auto-zone dividers
        zone_colors = {
            "intersection_1": (255, 191, 0),
            "connecting_road": (0, 215, 255),
            "intersection_2": (80, 220, 100),
        }
        for z_name, poly in zones_px.items():
            if len(poly) >= 3:
                cv2.polylines(frame, [poly], True, zone_colors[z_name], 1)
                lx, ly = int(poly[0][0]) + 8, int(poly[0][1]) + 20
                cv2.putText(frame, z_name.replace("_", " ").upper(), (lx, ly), cv2.FONT_HERSHEY_SIMPLEX, 0.45, zone_colors[z_name], 1)

        class_colors = {
            "car": (0, 230, 118),
            "motorcycle": (216, 112, 240),
            "bus": (0, 180, 255),
            "truck": (255, 165, 0),
        }
        for t in tracks:
            bx = [int(v) for v in t.bbox]
            color = (0, 90, 255) if t.is_stopped else class_colors.get(t.class_name, (0, 230, 118))
            cv2.rectangle(frame, (bx[0], bx[1]), (bx[2], bx[3]), color, 2)
            label = f"ID {t.track_id} {t.class_name} {t.confidence:.2f}"
            if t.speed_kmh is not None:
                label += f" {t.speed_kmh:.0f}km/h"
            cv2.putText(frame, label, (bx[0], max(18, bx[1] - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

        dt = max(1e-4, time.perf_counter() - t0)
        self.fps = round(0.8 * self.fps + 0.2 * (1.0 / dt), 1) if self.fps > 0 else round(1.0 / dt, 1)

        cv2.putText(
            frame,
            f"{self.selected_camera_name} ({self.resolution}) | {self.fps} FPS | {provenance}",
            (12, 24),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (255, 255, 255),
            2,
        )

        self.latest_metrics = {
            "authorized": True,
            "monitoring_active": True,
            "camera_connected": True,
            "active_index": self.active_index,
            "selected_camera_name": self.selected_camera_name,
            "selected_device_type": self.selected_device_type,
            "resolution": self.resolution,
            "fps": self.fps,
            "provenance": provenance,
            "is_calibrated": bool(self.roi_config.get("is_calibrated", False)),
            "roi_mode": self.roi_config.get("mode", "AUTO_FULL_FRAME"),
            **metrics,
        }
        return frame, self.latest_metrics

    def get_state(self) -> Dict[str, Any]:
        return dict(self.latest_metrics)

    @staticmethod
    def _make_status_frame(message: str, w: int = 640, h: int = 360) -> np.ndarray:
        img = np.zeros((h, w, 3), dtype=np.uint8)
        img[:] = (22, 28, 42)
        cv2.putText(img, message, (24, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (100, 200, 255), 2)
        return img

    def generate_live_mjpeg(self):
        while True:
            frame, _ = self.read_annotated_frame()
            ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
            if ok:
                yield (b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n")
            time.sleep(0.04)

    def generate_preview_mjpeg(self, index: int):
        """Preview a specific camera index before confirming 'Use This Camera'."""
        cap = None
        own_cap = False
        try:
            if self.cap is not None and self.cap.isOpened() and self.active_index == index:
                cap = self.cap
            else:
                cap = self._open_camera_with_fallback(index)
                own_cap = True

            while True:
                if cap is not None and cap.isOpened():
                    ret, f = cap.read()
                else:
                    ret, f = False, None
                img = cv2.resize(f, (640, 360)) if ret and f is not None else self._make_status_frame(f"Camera Index {index} Unavailable", 640, 360)
                ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
                if ok:
                    yield (b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n")
                time.sleep(0.05)
        finally:
            if own_cap and cap is not None:
                cap.release()


webcam_manager = WebcamManager()
