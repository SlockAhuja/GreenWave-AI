"""
GreenWave AI — USB Webcam Diagnostic Script
Scans OpenCV camera indexes (does not assume index 0), tests capture stability,
reports actual resolution, FPS, backend, and frame statistics.
"""

import argparse
import json
import sys
import time
import cv2


def probe_cameras(max_index: int = 8, test_frames: int = 20) -> dict:
    results = []
    backends = [
        ("CAP_DSHOW", cv2.CAP_DSHOW),
        ("CAP_MSMF", cv2.CAP_MSMF),
        ("CAP_ANY", cv2.CAP_ANY),
    ]

    for idx in range(max_index + 1):
        opened_with = None
        cap = None
        for b_name, b_id in backends:
            c = cv2.VideoCapture(idx, b_id)
            if c is not None and c.isOpened():
                ret, frame = c.read()
                if ret and frame is not None and frame.size > 0:
                    cap = c
                    opened_with = b_name
                    break
                c.release()
            elif c is not None:
                c.release()

        if cap is None:
            continue

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        reported_fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)

        # Capture stability test
        success_count = 0
        t_start = time.perf_counter()
        last_shape = None
        mean_luma = 0.0
        for _ in range(test_frames):
            ret, frame = cap.read()
            if ret and frame is not None and frame.size > 0:
                success_count += 1
                last_shape = frame.shape
                mean_luma = float(frame.mean())
        elapsed = max(1e-6, time.perf_counter() - t_start)
        measured_fps = round(success_count / elapsed, 2)
        cap.release()

        results.append({
            "index": idx,
            "backend": opened_with,
            "opened": True,
            "resolution": f"{width}x{height}",
            "width": width,
            "height": height,
            "reported_fps": round(reported_fps, 2),
            "measured_fps": measured_fps,
            "frames_requested": test_frames,
            "frames_captured": success_count,
            "capture_status": "STABLE" if success_count == test_frames else f"PARTIAL ({success_count}/{test_frames})",
            "mean_brightness": round(mean_luma, 1),
            "frame_shape": list(last_shape) if last_shape else None,
        })

    return {
        "opencv_version": cv2.__version__,
        "scanned_range": f"0..{max_index}",
        "available_indexes": [r["index"] for r in results],
        "cameras": results,
    }


def main():
    parser = argparse.ArgumentParser(description="GreenWave AI USB Webcam Diagnostic")
    parser.add_argument("--max-index", type=int, default=6, help="Highest camera index to probe")
    parser.add_argument("--frames", type=int, default=20, help="Frames to capture per camera for stability check")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    report = probe_cameras(max_index=args.max_index, test_frames=args.frames)
    if args.json:
        print(json.dumps(report, indent=2))
        return 0 if report["cameras"] else 1

    print("=== GreenWave AI — USB Webcam Diagnostic ===")
    print(f"OpenCV Version   : {report['opencv_version']}")
    print(f"Scanned Indexes  : {report['scanned_range']}")
    print(f"Available Indexes: {report['available_indexes']}")
    print()

    if not report["cameras"]:
        print("RESULT: FAIL — No working cameras detected.")
        return 1

    for cam in report["cameras"]:
        print(f"Camera Index {cam['index']} ({cam['backend']}):")
        print(f"  Opened          : {cam['opened']}")
        print(f"  Resolution      : {cam['resolution']}")
        print(f"  Reported FPS    : {cam['reported_fps']}")
        print(f"  Measured FPS    : {cam['measured_fps']}")
        print(f"  Capture Status  : {cam['capture_status']} ({cam['frames_captured']}/{cam['frames_requested']})")
        print(f"  Mean Brightness : {cam['mean_brightness']}")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())

