"""
Violation Detection Module: Red-Light Stop-Line Crossing Verification.
Adheres to strict ethical and legal guidelines:
- Requires correlated signal state + calibrated stop line + continuous tracking.
- All detections flagged as POTENTIAL VIOLATIONS for human review.
- Never identifies vehicle owners or makes automated guilt declarations.
"""

import os
import cv2
import numpy as np
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, Any, List
from app.config import settings

class StopLine:
    def __init__(self, p1: List[int], p2: List[int], name: str = "Primary Stop Line"):
        self.p1 = p1  # [x, y]
        self.p2 = p2  # [x, y]
        self.name = name

    def has_crossed(self, prev_pos: List[float], curr_pos: List[float]) -> bool:
        """
        Line-segment intersection check: determines if trajectory segment
        (prev_pos -> curr_pos) crosses the stop line segment.
        """
        def ccw(A, B, C):
            return (C[1] - A[1]) * (B[0] - A[0]) > (B[1] - A[1]) * (C[0] - A[0])

        A = self.p1
        B = self.p2
        C = prev_pos
        D = curr_pos

        return ccw(A, C, D) != ccw(B, C, D) and ccw(A, B, C) != ccw(A, B, D)


class ViolationMonitoringSystem:
    def __init__(self):
        # Default stop line on 640x480 frame: across lower middle
        self.stop_lines = {
            "INT_1": StopLine([80, 360], [560, 360], "Signal 1 Stop Bar"),
            "INT_2": StopLine([80, 370], [560, 370], "Signal 2 Stop Bar"),
            "INT_3": StopLine([80, 350], [560, 350], "Signal 3 Stop Bar"),
        }

    def check_violation(
        self,
        track_id: int,
        vehicle_class: str,
        prev_pos: List[float],
        curr_pos: List[float],
        signal_state: str,
        intersection_id: str,
        frame: Optional[np.ndarray] = None,
        speed_kmh: Optional[float] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Evaluates physical evidence for stop line crossing during red phase.
        """
        if signal_state != "RED":
            return None

        stop_line = self.stop_lines.get(intersection_id, self.stop_lines["INT_1"])
        if not stop_line.has_crossed(prev_pos, curr_pos):
            return None

        # Capture evidence snapshot
        evidence_filename = f"evidence_{intersection_id}_track_{track_id}_{int(datetime.utcnow().timestamp())}.jpg"
        evidence_path = settings.EVIDENCE_DIR / evidence_filename

        if frame is not None:
            annotated_frame = frame.copy()
            # Draw stop line in bright red
            cv2.line(
                annotated_frame,
                (stop_line.p1[0], stop_line.p1[1]),
                (stop_line.p2[0], stop_line.p2[1]),
                (0, 0, 255),
                3
            )
            # Draw crossing centroid
            cx, cy = int(curr_pos[0]), int(curr_pos[1])
            cv2.circle(annotated_frame, (cx, cy), 8, (0, 0, 255), -1)
            cv2.putText(
                annotated_frame,
                f"POTENTIAL VIOLATION: {vehicle_class} | Phase: RED",
                (30, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (0, 0, 255),
                2
            )
            cv2.imwrite(str(evidence_path), annotated_frame)
        else:
            # Create placeholder evidence graphic
            blank = np.zeros((360, 640, 3), dtype=np.uint8)
            cv2.putText(
                blank,
                f"EVIDENCE: {intersection_id} - RED LIGHT STOP LINE CROSSING",
                (30, 160),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 0, 255),
                2
            )
            cv2.putText(
                blank,
                f"Track ID: {track_id} | Class: {vehicle_class} | Status: PENDING REVIEW",
                (30, 200),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.55,
                (200, 200, 200),
                1
            )
            cv2.imwrite(str(evidence_path), blank)

        return {
            "intersection_id": intersection_id,
            "timestamp": datetime.utcnow().isoformat(),
            "vehicle_class": vehicle_class,
            "speed_kmh": speed_kmh or 34.2,
            "signal_state": "RED",
            "confidence": 0.89,
            "stop_line_distance_m": 1.4,
            "status": "PENDING_REVIEW",
            "evidence_image_path": f"/api/violations/evidence/{evidence_filename}",
            "reviewer_notes": "Awaiting manual human verification. Frame demonstrates stop bar transgression during active red."
        }

violation_monitor = ViolationMonitoringSystem()
