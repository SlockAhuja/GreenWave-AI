import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.hardware_bridge import (
    HardwareBridge,
    build_cmd_frame,
    parse_state_frame,
)
from app.cv.tracker import TrackedVehicle
from app.cv.webcam_manager import WebcamManager


def test_serial_cmd_frame_and_checksum():
    frame = build_cmd_frame(seq=7, mode="AI", i1_req="H1_GREEN", i2_req="H2_GREEN", g1_ms=10000, g2_ms=12000)
    assert frame.startswith("CMD|7|AI|H1_GREEN|H2_GREEN|10000|12000*")

    with pytest.raises(ValueError):
        build_cmd_frame(seq=8, mode="MANUAL", i1_req="BOTH_GREEN", i2_req="ALL_RED")


def test_parse_state_frame_validation():
    from app.core.hardware_bridge import compute_xor_checksum

    body = "STATE|AI|G|R|R|G|12345|1"
    valid_line = f"{body}*{compute_xor_checksum(body)}"
    parsed = parse_state_frame(valid_line)
    assert parsed is not None
    assert parsed["mode"] == "AI"
    assert parsed["int1_head1"] == "G"
    assert parsed["int2_head2"] == "G"
    assert parsed["watchdog_ok"] is True

    # Corrupted checksum must be rejected
    assert parse_state_frame(f"{body}*00") is None


def test_hardware_bridge_mode_exclusivity_and_estop():
    hb = HardwareBridge()
    hb.set_mode("AI")
    with pytest.raises(PermissionError):
        hb.send_manual_signal("H1_GREEN", "ALL_RED")

    hb.set_mode("MANUAL")
    res = hb.send_manual_signal("H1_GREEN", "ALL_RED")
    assert "CMD|" in res["frame"]

    estop = hb.emergency_stop()
    assert estop["operating_mode"] == "EMERGENCY_STOP"
    assert hb.signals["intersection_1"] == {"head1": "R", "head2": "R"}
    assert hb.signals["intersection_2"] == {"head1": "R", "head2": "R"}


def test_zone_metrics_uncalibrated_vs_calibrated():
    zones_px = {
        "intersection_1": np.array([[0, 0], [200, 0], [200, 200], [0, 200]], dtype=np.int32),
        "connecting_road": np.array([[210, 0], [500, 0], [500, 200], [210, 200]], dtype=np.int32),
        "intersection_2": np.array([[510, 0], [700, 0], [700, 200], [510, 200]], dtype=np.int32),
    }

    t1 = TrackedVehicle(1, [40, 40, 100, 100], "car", 1)
    t2 = TrackedVehicle(2, [300, 40, 360, 100], "car", 1)
    t2.history.append({"bbox": [310, 40, 370, 100], "frame": 2})
    t2.bbox = [310, 40, 370, 100]
    t2.speed_kmh = 18.0  # 5.0 m/s

    # Uncalibrated: predicted_arrival_s must remain None
    uncal = WebcamManager.evaluate_zone_metrics([t1, t2], zones_px, False, None, None)
    assert uncal["intersection_1_count"] == 1
    assert uncal["connecting_road_count"] == 1
    assert uncal["intersection_2_count"] == 0
    assert uncal["predicted_arrival_s"] is None

    # Calibrated: 2.0 m at 5.0 m/s = 0.4 s
    cal = WebcamManager.evaluate_zone_metrics([t1, t2], zones_px, True, 0.01, 2.0)
    assert cal["predicted_arrival_s"] == 0.4


def test_hardware_and_roi_api_endpoints():
    client = TestClient(app)

    r_status = client.get("/api/hardware/status")
    assert r_status.status_code == 200
    assert "operating_mode" in r_status.json()

    r_mode_ai = client.post("/api/hardware/mode", json={"mode": "AI"})
    assert r_mode_ai.status_code == 200

    # Manual command blocked while in AI mode
    r_manual_blocked = client.post(
        "/api/hardware/manual-signal",
        json={"intersection_1": "H1_GREEN", "intersection_2": "ALL_RED"},
    )
    assert r_manual_blocked.status_code == 409

    r_estop = client.post("/api/hardware/emergency-stop")
    assert r_estop.status_code == 200
    assert r_estop.json()["operating_mode"] == "EMERGENCY_STOP"

    r_roi = client.get("/api/cv/roi")
    assert r_roi.status_code == 200
    assert "zones" in r_roi.json()

    r_test = client.post("/api/hardware/test-connection")
    assert r_test.status_code == 200
    assert "firmware_compatible" in r_test.json()

    # Camera authorization & automatic monitoring checks
    r_auth_false = client.post("/api/cv/webcam/authorize", json={"authorized": False})
    assert r_auth_false.status_code == 200
    assert r_auth_false.json()["authorized"] is False

    # Cannot start monitoring without authorization
    r_start_unauth = client.post("/api/cv/webcam/start")
    assert r_start_unauth.status_code == 200
    assert r_start_unauth.json()["success"] is False

    r_metrics = client.get("/api/cv/webcam/metrics")
    assert r_metrics.status_code == 200
    assert r_metrics.json()["roi_mode"] in ("AUTO_FULL_FRAME", "CUSTOM_ROI")
    assert r_metrics.json()["arrival_status"] == "NOT_CALIBRATED"

    r_strat = client.post("/api/hardware/strategy", json={"strategy": "ADAPTIVE_TRAFFIC"})
    assert r_strat.status_code == 200
    assert r_strat.json()["optimization_strategy"] == "ADAPTIVE_TRAFFIC"

    r_strat_bad = client.post("/api/hardware/strategy", json={"strategy": "INVALID_STRAT"})
    assert r_strat_bad.status_code == 400

    # Ensure status exposes Arduino ACK/STATE and active_intersection
    r_st2 = client.get("/api/hardware/status")
    assert r_st2.status_code == 200
    body = r_st2.json()
    assert "last_state" in body
    assert "last_ack" in body
    assert "active_intersection" in body

