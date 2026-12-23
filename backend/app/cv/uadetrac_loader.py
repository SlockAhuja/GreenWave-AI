"""
UA-DETRAC Dataset Integration, XML Annotation Parser & Demo Video Generator.
Supports official UA-DETRAC vehicle detection benchmark formats:
- Classes: car, bus, van, others
- Annotations: XML with bounding boxes, occlusion status, orientation, vehicle attributes
"""

import os
import cv2
import numpy as np
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.config import settings

class UaDetracLoader:
    def __init__(self, dataset_dir: Optional[Path] = None):
        self.dataset_dir = dataset_dir or settings.DATASET_DIR
        self.dataset_dir.mkdir(parents=True, exist_ok=True)
        self.sample_video_path = settings.DATA_DIR / "sample_traffic_arterial.mp4"

    def get_dataset_info(self) -> Dict[str, Any]:
        """Returns dataset status, statistics, and configuration instructions."""
        sequences = list(self.dataset_dir.glob("MVI_*"))
        xml_files = list(self.dataset_dir.glob("*.xml"))
        is_installed = len(sequences) > 0 or len(xml_files) > 0

        return {
            "dataset_name": "UA-DETRAC (University at Albany - DEtection and TRACking)",
            "official_url": "https://detrac-db.rit.albany.edu/",
            "is_installed": is_installed,
            "installed_sequences": [s.name for s in sequences],
            "dataset_directory": str(self.dataset_dir),
            "supported_classes": ["car", "bus", "van", "truck"],
            "dataset_type": "Vehicle Detection & Multi-Object Tracking Benchmark",
            "violation_dataset_note": (
                "Important: UA-DETRAC is a detection/tracking dataset, not a labelled red-light violation dataset. "
                "GreenWave AI pairs UA-DETRAC tracking with virtual calibrated stop lines and signal state phases."
            ),
            "download_instructions": [
                "1. Visit https://detrac-db.rit.albany.edu/download and register.",
                "2. Download DETRAC-train-data.zip or DETRAC-test-data.zip (images) and XML annotations.",
                f"3. Extract sequence folders (e.g., MVI_20011, MVI_40131) into: {str(self.dataset_dir)}",
                "4. GreenWave AI will automatically index any MVI_* folder found."
            ]
        }

    def parse_detrac_xml(self, xml_path: Path) -> List[Dict[str, Any]]:
        """Parses UA-DETRAC XML annotation file."""
        if not xml_path.exists():
            return []

        tree = ET.parse(xml_path)
        root = tree.getroot()
        frames_data = []

        for frame in root.findall(".//frame"):
            frame_num = int(frame.get("num", 0))
            target_list = frame.find("target_list")
            boxes = []
            if target_list is not None:
                for target in target_list.findall("target"):
                    t_id = int(target.get("id", 0))
                    box = target.find("box")
                    attrib = target.find("attribute")
                    v_type = attrib.get("vehicle_type", "car") if attrib is not None else "car"
                    if box is not None:
                        left = float(box.get("left", 0))
                        top = float(box.get("top", 0))
                        width = float(box.get("width", 0))
                        height = float(box.get("height", 0))
                        boxes.append({
                            "target_id": t_id,
                            "bbox": [left, top, left + width, top + height],
                            "vehicle_type": v_type
                        })
            frames_data.append({"frame_num": frame_num, "targets": boxes})

        return frames_data

    def ensure_sample_video_exists(self) -> str:
        """
        Creates a synthetic arterial traffic video with moving cars, buses, and a signal stop-bar
        if no local video or UA-DETRAC dataset has been downloaded yet.
        """
        if self.sample_video_path.exists() and self.sample_video_path.stat().st_size > 10000:
            return str(self.sample_video_path)

        width, height = 640, 360
        fps = 20
        duration_s = 8
        total_frames = fps * duration_s

        # Use mp4v or XVID codec
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        out = cv2.VideoWriter(str(self.sample_video_path), fourcc, fps, (width, height))

        if not out.isOpened():
            # Try MJPG fallback
            fourcc = cv2.VideoWriter_fourcc(*'MJPG')
            out = cv2.VideoWriter(str(self.sample_video_path), fourcc, fps, (width, height))

        for f in range(total_frames):
            # Asphalt road background
            frame = np.full((height, width, 3), (35, 38, 46), dtype=np.uint8)

            # Road markings: curbs, lanes, dashed lines
            cv2.line(frame, (120, 0), (120, height), (70, 75, 85), 3)
            cv2.line(frame, (520, 0), (520, height), (70, 75, 85), 3)
            
            # Center lane dash
            for y_dash in range(0, height, 40):
                cv2.line(frame, (320, y_dash), (320, y_dash + 20), (200, 200, 200), 2)

            # Virtual stop line at y = 260
            cv2.line(frame, (120, 260), (520, 260), (255, 255, 255), 4)
            cv2.putText(frame, "STOP LINE", (130, 250), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)

            # Traffic signal graphic in top right
            sig_phase = "RED" if f < 70 else ("GREEN" if f < 130 else "YELLOW")
            sig_color = (0, 0, 255) if sig_phase == "RED" else ((0, 255, 0) if sig_phase == "GREEN" else (0, 200, 255))
            cv2.rectangle(frame, (550, 20), (620, 90), (20, 20, 20), -1)
            cv2.circle(frame, (585, 55), 18, sig_color, -1)
            cv2.putText(frame, sig_phase, (565, 82), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1)

            # Draw moving vehicles
            # Vehicle 1 (Lane 1: car)
            y1 = int((f * 7) % (height + 100)) - 60
            cv2.rectangle(frame, (190, y1), (250, y1 + 55), (60, 160, 230), -1)
            cv2.rectangle(frame, (190, y1), (250, y1 + 55), (200, 240, 255), 2)
            cv2.putText(frame, "Car #1", (195, y1 + 35), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 0, 0), 1)

            # Vehicle 2 (Lane 2: bus)
            y2 = int((f * 5 + 80) % (height + 150)) - 100
            cv2.rectangle(frame, (370, y2), (450, y2 + 95), (40, 200, 120), -1)
            cv2.rectangle(frame, (370, y2), (450, y2 + 95), (200, 255, 220), 2)
            cv2.putText(frame, "Bus #2", (385, y2 + 50), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 0), 1)

            # Overlay HUD
            cv2.putText(
                frame,
                "GreenWave AI - Synthetic Arterial CV Stream (Simulation Mode)",
                (20, 30),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (0, 240, 255),
                1
            )
            out.write(frame)

        out.release()
        return str(self.sample_video_path)

uadetrac_loader = UaDetracLoader()
