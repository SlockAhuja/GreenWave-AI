"""
GreenWave AI — Hardware Bridge & Serial Protocol Validator.
Manages operating modes (MANUAL, AI, EMERGENCY_STOP), communicates with NodeMCU
over Wi-Fi HTTP, validates all commands against safety rules, and records an
integration log.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import json

from app.config import settings

VALID_MODES = {"MANUAL", "AI", "EMERGENCY_STOP"}
VALID_HEAD_TARGETS = {"H1_GREEN", "H2_GREEN", "ALL_RED"}


def compute_xor_checksum(payload: str) -> str:
    cs = 0
    for ch in payload:
        cs ^= ord(ch)
    return f"{cs:02X}"


def build_cmd_frame(
    seq: int,
    mode: str,
    i1_req: str,
    i2_req: str,
    g1_ms: int = 8000,
    g2_ms: int = 8000,
) -> str:
    if mode == "EMERGENCY_STOP":
        mode_tok = "ESTOP"
        i1_req = "ALL_RED"
        i2_req = "ALL_RED"
    elif mode in ("MANUAL", "AI"):
        mode_tok = mode
    else:
        raise ValueError(f"Unsupported mode: {mode}")

    if i1_req not in VALID_HEAD_TARGETS or i2_req not in VALID_HEAD_TARGETS:
        raise ValueError(f"Invalid target state: i1={i1_req}, i2={i2_req}")

    g1_clamped = max(3000, min(30000, int(g1_ms)))
    g2_clamped = max(3000, min(30000, int(g2_ms)))
    body = f"CMD|{seq}|{mode_tok}|{i1_req}|{i2_req}|{g1_clamped}|{g2_clamped}"
    return f"{body}*{compute_xor_checksum(body)}"


def parse_state_frame(raw_line: str) -> Optional[Dict[str, Any]]:
    raw = raw_line.strip()
    if "*" not in raw:
        return None
    body, cs_hex = raw.rsplit("*", 1)
    if compute_xor_checksum(body) != cs_hex.upper():
        return None
    parts = body.split("|")
    if len(parts) < 8 or parts[0] != "STATE":
        return None
    return {
        "mode": parts[1],
        "int1_head1": parts[2],
        "int1_head2": parts[3],
        "int2_head1": parts[4],
        "int2_head2": parts[5],
        "uptime_ms": int(parts[6]) if parts[6].isdigit() else 0,
        "watchdog_ok": parts[7] == "1",
    }


class HardwareBridge:
    def __init__(self) -> None:
        self.operating_mode: str = "MANUAL"
        self.nodemcu_url: str = settings.NODEMCU_URL.strip().rstrip("/")
        self.nodemcu_connected: bool = False
        self.firmware_compatible: bool = False
        self.arduino_connected: bool = False
        self.last_error: Optional[str] = None
        self.last_state_raw: str = "NONE"
        self.last_ack_raw: str = "NONE"
        self.nodemcu_rssi: Optional[int] = None
        self.last_uno_rx_age_ms: Optional[int] = None
        self.arduino_mode: str = "UNKNOWN"
        self.watchdog_ok: bool = False
        self.last_phase_change_ts: Optional[float] = None
        self.target_green_s: float = 8.0
        self.seq: int = 1
        self.signals: Dict[str, Dict[str, str]] = {
            "intersection_1": {"head1": "R", "head2": "R"},
            "intersection_2": {"head1": "R", "head2": "R"},
        }
        self.integration_log: List[Dict[str, str]] = []
        self._log(f"HardwareBridge initialized (NodeMCU target: {self.nodemcu_url}).")

    def _log(self, message: str, level: str = "INFO") -> None:
        self.integration_log.append({
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": level,
            "message": message,
        })
        if len(self.integration_log) > 100:
            self.integration_log.pop(0)

    def set_nodemcu_url(self, url: str) -> Dict[str, Any]:
        cleaned = url.strip().rstrip("/")
        if cleaned and not cleaned.startswith(("http://", "https://")):
            cleaned = f"http://{cleaned}"
        self.nodemcu_url = cleaned
        self._log(f"NodeMCU endpoint set to '{cleaned or 'NONE'}'")
        return self.poll_nodemcu_status()

    def test_nodemcu_connection(self) -> Dict[str, Any]:
        """Verify reachability of NodeMCU HTTP server and API schema compatibility."""
        if not self.nodemcu_url:
            self.nodemcu_connected = False
            self.firmware_compatible = False
            return {
                "reachable": False,
                "firmware_compatible": False,
                "error": "NodeMCU URL is not configured.",
            }
        try:
            req = Request(f"{self.nodemcu_url}/status", method="GET")
            with urlopen(req, timeout=2.5) as resp:
                raw_text = resp.read().decode("utf-8")
            data = json.loads(raw_text)
            required_keys = {"wifi_connected", "ip", "arduino_connected", "last_state"}
            missing = sorted(required_keys - set(data.keys()))
            if missing:
                self.nodemcu_connected = True
                self.firmware_compatible = False
                self.last_error = f"Incompatible /status schema; missing keys: {missing}"
                self._log(self.last_error, level="WARN")
                return {
                    "reachable": True,
                    "firmware_compatible": False,
                    "missing_keys": missing,
                    "raw": data,
                    "error": self.last_error,
                }
            self.nodemcu_connected = bool(data.get("wifi_connected", True))
            self.firmware_compatible = True
            self.arduino_connected = bool(data.get("arduino_connected", False))
            self.last_error = None
            self._log(f"NodeMCU verified at {self.nodemcu_url} (RSSI={data.get('rssi')}, Arduino={self.arduino_connected})")
            return {
                "reachable": True,
                "firmware_compatible": True,
                "nodemcu_connected": self.nodemcu_connected,
                "arduino_connected": self.arduino_connected,
                "raw": data,
            }
        except Exception as exc:
            self.nodemcu_connected = False
            self.firmware_compatible = False
            self.arduino_connected = False
            self.last_error = str(exc)
            self._log(f"NodeMCU connection test failed: {exc}", level="WARN")
            return {
                "reachable": False,
                "firmware_compatible": False,
                "error": str(exc),
                "hint": "Ensure greenwave_nodemcu.ino is uploaded and serving port 80.",
            }

    def poll_nodemcu_status(self) -> Dict[str, Any]:
        if not self.nodemcu_url:
            self.nodemcu_connected = False
            self.firmware_compatible = False
            self.arduino_connected = False
            return {"nodemcu_connected": False, "arduino_connected": False, "detail": "NodeMCU URL not configured"}

        try:
            req = Request(f"{self.nodemcu_url}/status", method="GET")
            with urlopen(req, timeout=2.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            self.nodemcu_connected = bool(data.get("wifi_connected", True))
            self.firmware_compatible = {"wifi_connected", "ip", "arduino_connected", "last_state"}.issubset(data.keys())
            self.arduino_connected = bool(data.get("arduino_connected", False))
            self.last_state_raw = str(data.get("last_state", "NONE"))
            self.last_ack_raw = str(data.get("last_ack", "NONE"))
            self.nodemcu_rssi = data.get("rssi")
            self.last_uno_rx_age_ms = data.get("last_uno_rx_age_ms")
            self.last_error = None
            parsed = parse_state_frame(self.last_state_raw)
            if parsed:
                new_signals = {
                    "intersection_1": {"head1": parsed["int1_head1"], "head2": parsed["int1_head2"]},
                    "intersection_2": {"head1": parsed["int2_head1"], "head2": parsed["int2_head2"]},
                }
                if new_signals != self.signals:
                    import time as _t
                    self.last_phase_change_ts = _t.time()
                self.signals = new_signals
                self.arduino_mode = parsed["mode"]
                self.watchdog_ok = parsed["watchdog_ok"]
            return {
                "nodemcu_connected": self.nodemcu_connected,
                "firmware_compatible": self.firmware_compatible,
                "arduino_connected": self.arduino_connected,
                "raw": data,
            }
        except Exception as exc:
            self.nodemcu_connected = False
            self.firmware_compatible = False
            self.arduino_connected = False
            self.last_error = str(exc)
            return {"nodemcu_connected": False, "firmware_compatible": False, "arduino_connected": False, "error": str(exc)}

    def _dispatch_to_nodemcu(self, endpoint: str, params: Dict[str, Any]) -> Dict[str, Any]:
        if not self.nodemcu_url:
            return {"dispatched": False, "reason": "NodeMCU URL not configured"}
        try:
            qs = urlencode(params)
            req = Request(f"{self.nodemcu_url}{endpoint}?{qs}", method="POST")
            with urlopen(req, timeout=2.5) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            self.nodemcu_connected = True
            self.last_error = None
            return {"dispatched": True, "response": body}
        except Exception as exc:
            self.nodemcu_connected = False
            self.last_error = str(exc)
            self._log(f"NodeMCU dispatch error: {exc}", level="WARN")
            return {"dispatched": False, "error": str(exc)}

    def set_mode(self, mode: str) -> Dict[str, Any]:
        if mode not in VALID_MODES:
            raise ValueError(f"Invalid mode '{mode}'. Must be one of {sorted(VALID_MODES)}")
        self.operating_mode = mode
        self._log(f"Operating mode switched to {mode}")
        if mode == "EMERGENCY_STOP":
            return self.emergency_stop()
        return {"operating_mode": self.operating_mode}

    def send_manual_signal(self, i1_req: str, i2_req: str) -> Dict[str, Any]:
        if self.operating_mode != "MANUAL":
            raise PermissionError(
                f"Manual signal rejected: current mode is {self.operating_mode}. Switch to MANUAL first."
            )
        frame = build_cmd_frame(self.seq, "MANUAL", i1_req, i2_req)
        self.seq += 1
        self._log(f"MANUAL command validated: {frame}")
        res = self._dispatch_to_nodemcu("/command", {"mode": "MANUAL", "i1": i1_req, "i2": i2_req})
        return {"frame": frame, **res}

    def send_ai_signal(self, i1_req: str, i2_req: str, g1_ms: int, g2_ms: int) -> Dict[str, Any]:
        if self.operating_mode != "AI":
            return {"skipped": True, "reason": f"Mode is {self.operating_mode}"}
        frame = build_cmd_frame(self.seq, "AI", i1_req, i2_req, g1_ms, g2_ms)
        self.seq += 1
        res = self._dispatch_to_nodemcu(
            "/command",
            {"mode": "AI", "i1": i1_req, "i2": i2_req, "g1": g1_ms, "g2": g2_ms},
        )
        return {"frame": frame, **res}

    def emergency_stop(self) -> Dict[str, Any]:
        self.operating_mode = "EMERGENCY_STOP"
        frame = build_cmd_frame(self.seq, "EMERGENCY_STOP", "ALL_RED", "ALL_RED", 0, 0)
        self.seq += 1
        self.signals = {
            "intersection_1": {"head1": "R", "head2": "R"},
            "intersection_2": {"head1": "R", "head2": "R"},
        }
        self._log("EMERGENCY STOP triggered — all signals locked to ALL_RED", level="ALERT")
        res = self._dispatch_to_nodemcu("/emergency_stop", {})
        return {"operating_mode": self.operating_mode, "frame": frame, **res}

    def send_led_test(self, led_index: int) -> Dict[str, Any]:
        if led_index < -1 or led_index > 11:
            raise ValueError("led_index must be -1 (exit) or 0..11")
        self._log(f"LED_TEST requested for index {led_index}")
        return self._dispatch_to_nodemcu("/led_test", {"led": led_index})


hardware_bridge = HardwareBridge()

