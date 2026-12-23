"""
Multi-Vehicle Object Tracker and Geometric Density/Speed Estimator.
Implements IoU/Centroid association compatible with ByteTrack tracking principles.
Only computes vehicle speed when camera geometric calibration is supplied.
"""

import math
from typing import List, Dict, Any, Optional

class TrackedVehicle:
    def __init__(
        self,
        track_id: int,
        bbox: List[float],
        class_name: str,
        frame_idx: int,
        confidence: float = 0.0,
    ):
        self.track_id = track_id
        self.bbox = bbox  # [x1, y1, x2, y2]
        self.class_name = class_name
        self.confidence = confidence
        self.history: List[Dict[str, Any]] = [{"bbox": bbox, "frame": frame_idx}]
        self.missed_frames = 0
        self.is_stopped = False
        self.stopped_frames = 0
        self.speed_kmh: Optional[float] = None
        self.crossed_stop_line = False

    @property
    def centroid(self) -> List[float]:
        return [
            (self.bbox[0] + self.bbox[2]) / 2.0,
            (self.bbox[1] + self.bbox[3]) / 2.0
        ]

    def update(
        self,
        bbox: List[float],
        frame_idx: int,
        fps: float = 25.0,
        calibration_scale_m_per_px: Optional[float] = None,
        confidence: Optional[float] = None,
    ):
        prev_centroid = self.centroid
        self.bbox = bbox
        if confidence is not None:
            self.confidence = confidence
        self.missed_frames = 0
        self.history.append({"bbox": bbox, "frame": frame_idx})
        if len(self.history) > 30:
            self.history.pop(0)

        # Speed calculation requires explicit camera geometric calibration
        curr_centroid = self.centroid
        pixel_displacement = math.hypot(
            curr_centroid[0] - prev_centroid[0],
            curr_centroid[1] - prev_centroid[1]
        )

        if calibration_scale_m_per_px is not None and calibration_scale_m_per_px > 0:
            distance_meters = pixel_displacement * calibration_scale_m_per_px
            speed_mps = distance_meters * fps
            self.speed_kmh = round(speed_mps * 3.6, 1)
        else:
            # Camera uncalibrated; never invent fake measurements
            self.speed_kmh = None

        # Queue tracking: vehicle stationary in pixel space for > 15 frames
        if pixel_displacement < 2.0:
            self.stopped_frames += 1
            if self.stopped_frames > 15:
                self.is_stopped = True
        else:
            self.stopped_frames = max(0, self.stopped_frames - 2)
            self.is_stopped = False


class VehicleTracker:
    def __init__(self, max_missed_frames: int = 10, iou_threshold: float = 0.3):
        self.max_missed_frames = max_missed_frames
        self.iou_threshold = iou_threshold
        self.tracks: Dict[int, TrackedVehicle] = {}
        self.next_id = 1
        self.total_counted = 0
        self.class_counts = {"car": 0, "bus": 0, "van": 0, "truck": 0, "motorcycle": 0}

    @staticmethod
    def compute_iou(boxA: List[float], boxB: List[float]) -> float:
        xA = max(boxA[0], boxB[0])
        yA = max(boxA[1], boxB[1])
        xB = min(boxA[2], boxB[2])
        yB = min(boxA[3], boxB[3])

        interArea = max(0.0, xB - xA) * max(0.0, yB - yA)
        boxAArea = max(1.0, (boxA[2] - boxA[0]) * (boxA[3] - boxA[1]))
        boxBArea = max(1.0, (boxB[2] - boxB[0]) * (boxB[3] - boxB[1]))

        iou = interArea / float(boxAArea + boxBArea - interArea)
        return iou

    def update(
        self,
        detections: List[Dict[str, Any]],
        frame_idx: int,
        fps: float = 25.0,
        calibration_scale_m_per_px: Optional[float] = None
    ) -> List[TrackedVehicle]:
        # Associate detections to tracks via IoU
        matched_track_ids = set()
        unmatched_detections = []

        for det in detections:
            bbox = det["bbox"]
            cls_name = det.get("class_name", "car")
            best_iou = 0.0
            best_track_id = None

            for track_id, track in self.tracks.items():
                if track_id in matched_track_ids:
                    continue
                iou = self.compute_iou(bbox, track.bbox)
                if iou > best_iou:
                    best_iou = iou
                    best_track_id = track_id

            if best_iou >= self.iou_threshold and best_track_id is not None:
                self.tracks[best_track_id].update(
                    bbox,
                    frame_idx,
                    fps=fps,
                    calibration_scale_m_per_px=calibration_scale_m_per_px,
                    confidence=det.get("confidence"),
                )
                matched_track_ids.add(best_track_id)
            else:
                unmatched_detections.append(det)

        # Mark missed frames
        dead_tracks = []
        for track_id, track in self.tracks.items():
            if track_id not in matched_track_ids:
                track.missed_frames += 1
                if track.missed_frames > self.max_missed_frames:
                    dead_tracks.append(track_id)

        for track_id in dead_tracks:
            del self.tracks[track_id]

        # Initialize new tracks
        for det in unmatched_detections:
            new_track = TrackedVehicle(
                self.next_id,
                det["bbox"],
                det.get("class_name", "car"),
                frame_idx,
                confidence=float(det.get("confidence", 0.0)),
            )
            self.tracks[self.next_id] = new_track
            self.total_counted += 1
            c = det.get("class_name", "car")
            self.class_counts[c] = self.class_counts.get(c, 0) + 1
            self.next_id += 1

        return list(self.tracks.values())

    def get_summary(self) -> Dict[str, Any]:
        active_tracks = list(self.tracks.values())
        queue_count = sum(1 for t in active_tracks if t.is_stopped)
        return {
            "active_tracks_count": len(active_tracks),
            "total_lifetime_vehicles": self.total_counted,
            "class_counts": self.class_counts,
            "estimated_queue_length": queue_count,
            "is_calibrated": False
        }
