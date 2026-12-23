"""
Hardware Integration & Control Routes for GreenWave AI.
Exposes NodeMCU Wi-Fi status, Arduino serial link status, Operating Mode
(MANUAL, AI, EMERGENCY_STOP), manual signal commands, LED test, and COM port scan.
"""

from typing import Dict, Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.hardware_bridge import hardware_bridge
from app.cv.webcam_manager import webcam_manager

router = APIRouter(prefix="/hardware", tags=["Hardware Prototype"])


class NodeMcuConfigRequest(BaseModel):
    url: str


class ModeRequest(BaseModel):
    mode: str


class ManualSignalRequest(BaseModel):
    intersection_1: str = "ALL_RED"
    intersection_2: str = "ALL_RED"


class LedTestRequest(BaseModel):
    led_index: int


class StrategyRequest(BaseModel):
    strategy: str


@router.get("/status")
def get_hardware_status() -> Dict[str, Any]:
    if hardware_bridge.nodemcu_url:
        hardware_bridge.poll_nodemcu_status()
    cv_metrics = webcam_manager.get_state()

    # If AI mode is active and camera is live, issue AI coordination command
    ai_dispatch = None
    if hardware_bridge.operating_mode == "AI" and cv_metrics.get("camera_connected") and cv_metrics.get("monitoring_active"):
        ai_dispatch = hardware_bridge.send_ai_signal(
            cv_metrics.get("recommended_i1", "H1_GREEN"),
            cv_metrics.get("recommended_i2", "H1_GREEN"),
            cv_metrics.get("recommended_g1_ms", 8000),
            cv_metrics.get("recommended_g2_ms", 8000),
        )

    i1 = hardware_bridge.signals["intersection_1"]
    i2 = hardware_bridge.signals["intersection_2"]
    active_int = []
    if i1["head1"] in ("G", "Y") or i1["head2"] in ("G", "Y"):
        active_int.append("Intersection 1")
    if i2["head1"] in ("G", "Y") or i2["head2"] in ("G", "Y"):
        active_int.append("Intersection 2")

    import time as _t
    phase_remaining_s = None
    if hardware_bridge.last_phase_change_ts is not None:
        elapsed = _t.time() - hardware_bridge.last_phase_change_ts
        phase_remaining_s = round(max(0.0, hardware_bridge.target_green_s - elapsed), 1)

    return {
        "operating_mode": hardware_bridge.operating_mode,
        "arduino_mode": hardware_bridge.arduino_mode,
        "watchdog_ok": hardware_bridge.watchdog_ok,
        "optimization_strategy": webcam_manager.optimization_strategy,
        "nodemcu_url": hardware_bridge.nodemcu_url,
        "nodemcu_connected": hardware_bridge.nodemcu_connected,
        "nodemcu_rssi": hardware_bridge.nodemcu_rssi,
        "last_uno_rx_age_ms": hardware_bridge.last_uno_rx_age_ms,
        "firmware_compatible": hardware_bridge.firmware_compatible,
        "arduino_connected": hardware_bridge.arduino_connected,
        "camera_connected": cv_metrics.get("camera_connected", False),
        "signals": hardware_bridge.signals,
        "active_intersection": ", ".join(active_int) if active_int else "ALL_RED (Clearance/Idle)",
        "phase_remaining_s": phase_remaining_s,
        "last_state": hardware_bridge.last_state_raw,
        "last_ack": hardware_bridge.last_ack_raw,
        "cv_metrics": cv_metrics,
        "ai_dispatch": ai_dispatch,
        "last_error": hardware_bridge.last_error,
        "integration_log": hardware_bridge.integration_log[-25:],
    }


@router.post("/strategy")
def set_optimization_strategy(req: StrategyRequest) -> Dict[str, Any]:
    try:
        strat = webcam_manager.set_strategy(req.strategy.upper())
        return {"optimization_strategy": strat}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/test-connection")
def test_nodemcu_connection() -> Dict[str, Any]:
    return hardware_bridge.test_nodemcu_connection()


@router.get("/serial-ports")
def list_serial_ports() -> Dict[str, Any]:
    try:
        import serial.tools.list_ports
        ports = [
            {
                "device": p.device,
                "description": p.description,
                "hwid": p.hwid,
            }
            for p in serial.tools.list_ports.comports()
        ]
        return {"pyserial_available": True, "ports": ports}
    except ImportError:
        return {
            "pyserial_available": False,
            "ports": [],
            "note": "Install pyserial to scan USB COM ports directly from Python.",
        }


@router.post("/nodemcu-url")
def configure_nodemcu_url(req: NodeMcuConfigRequest) -> Dict[str, Any]:
    return hardware_bridge.set_nodemcu_url(req.url)


@router.post("/mode")
def set_operating_mode(req: ModeRequest) -> Dict[str, Any]:
    try:
        return hardware_bridge.set_mode(req.mode.upper())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/manual-signal")
def send_manual_signal(req: ManualSignalRequest) -> Dict[str, Any]:
    try:
        return hardware_bridge.send_manual_signal(
            req.intersection_1.upper(),
            req.intersection_2.upper(),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/emergency-stop")
def trigger_emergency_stop() -> Dict[str, Any]:
    return hardware_bridge.emergency_stop()


@router.post("/led-test")
def trigger_led_test(req: LedTestRequest) -> Dict[str, Any]:
    try:
        return hardware_bridge.send_led_test(req.led_index)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

