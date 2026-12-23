import React, { useState, useEffect } from 'react';
import {
  Camera,
  Cpu,
  Wifi,
  WifiOff,
  AlertOctagon,
  Sliders,
  CheckCircle2,
  Activity,
  Radio,
  Server,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { buildApiUrl } from '../config/runtime';
import { useCamera } from '../context/CameraContext';
import { CameraSetupPanel } from '../components/CameraSetupPanel';

const LED_GROUPS = [
  {
    group: 'I1 Head 1 (D2–D4)',
    leds: [
      { idx: 0, label: 'Red', pin: 'D2' },
      { idx: 1, label: 'Yellow', pin: 'D3' },
      { idx: 2, label: 'Green', pin: 'D4' },
    ],
  },
  {
    group: 'I1 Head 2 (D5–D7)',
    leds: [
      { idx: 3, label: 'Red', pin: 'D5' },
      { idx: 4, label: 'Yellow', pin: 'D6' },
      { idx: 5, label: 'Green', pin: 'D7' },
    ],
  },
  {
    group: 'I2 Head 1 (D8–D10)',
    leds: [
      { idx: 6, label: 'Red', pin: 'D8' },
      { idx: 7, label: 'Yellow', pin: 'D9' },
      { idx: 8, label: 'Green', pin: 'D10' },
    ],
  },
  {
    group: 'I2 Head 2 (D11–D13)',
    leds: [
      { idx: 9, label: 'Red', pin: 'D11' },
      { idx: 10, label: 'Yellow', pin: 'D12' },
      { idx: 11, label: 'Green', pin: 'D13' },
    ],
  },
];

const SignalHeadHousing: React.FC<{ title: string; pins: string; state: string }> = ({
  title,
  pins,
  state,
}) => {
  const isR = state === 'R' || !['G', 'Y'].includes(state);
  const isY = state === 'Y';
  const isG = state === 'G';

  return (
    <div className="bg-[#090d16] border border-slate-800 rounded-md p-2.5 flex flex-col items-center gap-1.5 w-full">
      <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{title}</span>
      <span className="text-[10px] font-mono text-slate-500">{pins}</span>
      <div className="flex flex-col gap-2 px-2.5 py-2 rounded-md bg-slate-950 border border-slate-800">
        <span
          className={`w-4 h-4 rounded-full border transition-all ${
            isR
              ? 'bg-rose-500 border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.85)]'
              : 'bg-rose-950/40 border-slate-800'
          }`}
          title="Red"
        />
        <span
          className={`w-4 h-4 rounded-full border transition-all ${
            isY
              ? 'bg-amber-400 border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.85)]'
              : 'bg-amber-950/30 border-slate-800'
          }`}
          title="Yellow"
        />
        <span
          className={`w-4 h-4 rounded-full border transition-all ${
            isG
              ? 'bg-emerald-500 border-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.85)]'
              : 'bg-emerald-950/30 border-slate-800'
          }`}
          title="Green"
        />
      </div>
      <span
        className={`text-[10px] font-mono font-bold ${
          isG ? 'text-emerald-400' : isY ? 'text-amber-400' : 'text-rose-400'
        }`}
      >
        {isG ? 'GREEN' : isY ? 'YELLOW' : 'RED'}
      </span>
    </div>
  );
};

export const HardwarePrototypePage: React.FC = () => {
  const { metrics: cv, cameraStateLabel, detectionStateLabel, selectedCamera } = useCamera();
  const [hardwareStatus, setHardwareStatus] = useState<any>(null);
  const [backendOffline, setBackendOffline] = useState<boolean>(false);
  const [nodemcuUrlInput, setNodemcuUrlInput] = useState<string>('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [pendingModeConfirm, setPendingModeConfirm] = useState<'MANUAL' | 'AI' | null>(null);
  const [showRegions, setShowRegions] = useState<boolean>(false);
  const [roiJson, setRoiJson] = useState<string>('');

  const fetchStatus = async () => {
    try {
      const res = await fetch(buildApiUrl('/hardware/status'));
      if (res.ok) {
        const data = await res.json();
        setHardwareStatus(data);
        setBackendOffline(false);
        if (data.nodemcu_url && !nodemcuUrlInput) {
          setNodemcuUrlInput(data.nodemcu_url);
        }
      } else {
        setBackendOffline(true);
      }
    } catch {
      setBackendOffline(true);
      setHardwareStatus(null);
    }
  };

  useEffect(() => {
    fetchStatus();
    fetch(buildApiUrl('/cv/roi'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRoiJson(JSON.stringify(d, null, 2));
      })
      .catch(() => {});
    const timer = window.setInterval(fetchStatus, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const confirmOperatingMode = async (targetMode: 'MANUAL' | 'AI') => {
    try {
      const res = await fetch(buildApiUrl('/hardware/mode'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: targetMode }),
      });
      if (res.ok) {
        setActionBanner(`Operating mode switched to ${targetMode}.`);
        setPendingModeConfirm(null);
        fetchStatus();
      }
    } catch (e: any) {
      setActionBanner(`Mode change failed: ${e.message}`);
    }
  };

  const setStrategy = async (strategy: string) => {
    try {
      const res = await fetch(buildApiUrl('/hardware/strategy'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy }),
      });
      if (res.ok) {
        setActionBanner(`Optimization strategy set to ${strategy.replace(/_/g, ' ')}.`);
        fetchStatus();
      }
    } catch (e: any) {
      setActionBanner(`Strategy change failed: ${e.message}`);
    }
  };

  const sendManualSignal = async (i1: string, i2: string) => {
    try {
      const res = await fetch(buildApiUrl('/hardware/manual-signal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intersection_1: i1, intersection_2: i2 }),
      });
      const data = await res.json();
      setActionBanner(
        !res.ok
          ? data.detail || 'Manual command rejected.'
          : `Manual command dispatched: I1=${i1}, I2=${i2} (signal heads reflect actual Arduino state)`
      );
      fetchStatus();
    } catch (e: any) {
      setActionBanner(`Manual command error: ${e.message}`);
    }
  };

  const triggerEmergencyStop = async () => {
    setPendingModeConfirm(null);
    await fetch(buildApiUrl('/hardware/emergency-stop'), { method: 'POST' });
    setActionBanner('EMERGENCY STOP activated — all intersections locked to ALL_RED.');
    fetchStatus();
  };

  const saveNodemcuUrl = async () => {
    const res = await fetch(buildApiUrl('/hardware/nodemcu-url'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: nodemcuUrlInput }),
    });
    const data = await res.json();
    setActionBanner(
      data.nodemcu_connected
        ? `Connected to NodeMCU at ${nodemcuUrlInput} (API compatible: ${data.firmware_compatible ? 'YES' : 'NO'})`
        : `Saved NodeMCU URL (${nodemcuUrlInput}) — ${data.error || 'unreachable'}`
    );
    fetchStatus();
  };

  const testNodemcuConnection = async () => {
    const res = await fetch(buildApiUrl('/hardware/test-connection'), { method: 'POST' });
    const data = await res.json();
    if (data.reachable && data.firmware_compatible) {
      setActionBanner(
        `NodeMCU verified! Firmware API compatible. Arduino UART: ${data.arduino_connected ? 'Linked' : 'Not connected'}.`
      );
    } else {
      setActionBanner(
        `NodeMCU test failed: ${data.error || 'Incompatible firmware'} ${data.hint ? `(${data.hint})` : ''}`
      );
    }
    fetchStatus();
  };

  const triggerLedTest = async (ledIndex: number) => {
    await fetch(buildApiUrl('/hardware/led-test'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ led_index: ledIndex }),
    });
    setActionBanner(ledIndex === -1 ? 'Exited LED test mode.' : `LED diagnostic sent for index ${ledIndex}.`);
  };

  const saveCustomRegions = async () => {
    try {
      const parsed = JSON.parse(roiJson);
      const res = await fetch(buildApiUrl('/cv/roi'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (res.ok) setActionBanner('Normalized region configuration saved.');
    } catch (e: any) {
      setActionBanner(`Invalid region JSON: ${e.message}`);
    }
  };

  const sig = hardwareStatus?.signals || {
    intersection_1: { head1: 'R', head2: 'R' },
    intersection_2: { head1: 'R', head2: 'R' },
  };
  const mode = hardwareStatus?.operating_mode || 'MANUAL';
  const strategy = hardwareStatus?.optimization_strategy || 'PREDICTIVE_GREEN_WAVE';
  const i1m = cv.intersection_1_metrics || {
    vehicle_count: cv.intersection_1_count ?? 0,
    queue_length: 0,
    traffic_density: 0,
    arrival_rate_vpm: 0,
    estimated_wait_s: 0,
    condition: 'FREE_FLOW',
  };
  const i2m = cv.intersection_2_metrics || {
    vehicle_count: cv.intersection_2_count ?? 0,
    queue_length: 0,
    traffic_density: 0,
    arrival_rate_vpm: 0,
    estimated_wait_s: 0,
    condition: 'FREE_FLOW',
  };

  const conditionBadge = (cond: string) => {
    if (cond === 'CONGESTED') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
    if (cond === 'MODERATE') return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  };

  return (
    <div className="space-y-4 text-slate-200">
      {/* ROW 1 — SYSTEM STATUS STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">NodeMCU Wi-Fi</span>
            <span className={`text-xs font-semibold truncate block ${hardwareStatus?.nodemcu_connected ? 'text-emerald-400' : 'text-rose-400'}`}>
              {hardwareStatus?.nodemcu_connected
                ? hardwareStatus?.firmware_compatible
                  ? 'Connected (API OK)'
                  : 'Connected (No API)'
                : 'Disconnected'}
            </span>
          </div>
          {hardwareStatus?.nodemcu_connected ? (
            <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
          )}
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Arduino UART</span>
            <span className={`text-xs font-semibold truncate block ${hardwareStatus?.arduino_connected ? 'text-emerald-400' : 'text-rose-400'}`}>
              {hardwareStatus?.arduino_connected ? 'Linked (9600 baud)' : 'Disconnected'}
            </span>
          </div>
          <Cpu className={`w-4 h-4 shrink-0 ${hardwareStatus?.arduino_connected ? 'text-emerald-400' : 'text-rose-400'}`} />
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">USB Webcam</span>
            <span className={`text-xs font-semibold truncate block ${cv.camera_connected ? 'text-emerald-400' : 'text-amber-400'}`}>
              {cv.camera_connected
                ? `${cv.selected_camera_name || selectedCamera?.name || 'USB Cam'}`
                : cameraStateLabel}
            </span>
          </div>
          <Camera className={`w-4 h-4 shrink-0 ${cv.camera_connected ? 'text-emerald-400' : 'text-amber-400'}`} />
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Backend API</span>
            <span className={`text-xs font-semibold truncate block ${hardwareStatus ? 'text-emerald-400' : 'text-rose-400'}`}>
              {hardwareStatus ? 'FastAPI Online' : 'Unreachable'}
            </span>
          </div>
          <Server className={`w-4 h-4 shrink-0 ${hardwareStatus ? 'text-emerald-400' : 'text-rose-400'}`} />
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">AI Detection</span>
            <span className={`text-xs font-semibold truncate block ${cv.monitoring_active ? 'text-cyan-400' : 'text-slate-400'}`}>
              {detectionStateLabel}
            </span>
          </div>
          <Activity className={`w-4 h-4 shrink-0 ${cv.monitoring_active ? 'text-cyan-400' : 'text-slate-500'}`} />
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-slate-400 block">Operating Mode</span>
            <span
              className={`text-xs font-mono font-bold truncate block ${
                mode === 'EMERGENCY_STOP'
                  ? 'text-rose-400'
                  : mode === 'AI'
                  ? 'text-cyan-400'
                  : 'text-emerald-400'
              }`}
            >
              {mode}
            </span>
          </div>
          <Radio className="w-4 h-4 text-cyan-400 shrink-0" />
        </div>
      </div>

      {backendOffline && (
        <div className="px-4 py-3 rounded-lg bg-rose-950/50 border border-rose-800 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Local Edge Backend Offline:</strong> Physical USB webcam, YOLOv8, NodeMCU, and Arduino controls require the local FastAPI edge backend (or a configured HTTPS tunnel in System Settings).
          </span>
          <button
            onClick={fetchStatus}
            className="px-3 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {actionBanner && (
        <div className="px-4 py-2 rounded-lg bg-cyan-950/60 border border-cyan-800 text-xs text-cyan-200 flex items-center justify-between gap-2">
          <span>{actionBanner}</span>
          <button onClick={() => setActionBanner(null)} className="text-xs underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* ROW 2 — MAIN MONITORING AREA (50% Webcam / 50% Two-Intersection Signal Controller) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6">
          <CameraSetupPanel />
        </div>

        {/* Two-Intersection Signal Controller (Non-Overlapping 4-Head Schematic) */}
        <div className="lg:col-span-6 bg-[#0f172a] border border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-white m-0">
                Two-Intersection Signal Controller
              </h2>
              <p className="text-[11px] text-slate-400 m-0 mt-0.5">
                Displays actual Arduino-reported LED state • Active:{' '}
                <span className="text-cyan-400 font-semibold">
                  {hardwareStatus?.active_intersection || 'ALL_RED'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-[#090d16] border border-slate-800 text-slate-300 flex items-center gap-1">
                <Clock className="w-3 h-3 text-cyan-400" />
                {hardwareStatus?.phase_remaining_s !== null && hardwareStatus?.phase_remaining_s !== undefined
                  ? `${hardwareStatus.phase_remaining_s}s`
                  : 'N/A'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#090d16] border border-slate-800 text-slate-300">
                Uno: {hardwareStatus?.arduino_mode || 'UNKNOWN'}
              </span>
            </div>
          </div>

          {/* 3-Column Non-Overlapping Corridor Layout: I1 | Connecting Road | I2 */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center flex-1">
            {/* Intersection 1 */}
            <div className="md:col-span-4 bg-[#0b1120] border border-slate-800 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-400">Intersection 1</span>
                <span className="text-[10px] font-mono text-slate-500">D2–D7</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <SignalHeadHousing title="I1 Head 1" pins="D2 / D3 / D4" state={sig.intersection_1.head1} />
                <SignalHeadHousing title="I1 Head 2" pins="D5 / D6 / D7" state={sig.intersection_1.head2} />
              </div>
            </div>

            {/* Connecting Road Corridor */}
            <div className="md:col-span-3 bg-[#090d16] border border-slate-800 rounded-lg p-3 flex flex-col items-center justify-center gap-2 text-center min-h-[140px]">
              <span className="text-[10px] font-mono uppercase text-slate-400">Connecting Road</span>
              <div className="w-full py-2 px-2 rounded bg-slate-900 border-y border-dashed border-slate-700 flex items-center justify-center gap-1.5">
                <span className="text-xs font-mono font-bold text-cyan-400">
                  {cv.connecting_road_count ?? 0} veh
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {cv.dominant_direction || 'UNKNOWN'}
              </span>
            </div>

            {/* Intersection 2 */}
            <div className="md:col-span-4 bg-[#0b1120] border border-slate-800 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-400">Intersection 2</span>
                <span className="text-[10px] font-mono text-slate-500">D8–D13</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <SignalHeadHousing title="I2 Head 1" pins="D8 / D9 / D10" state={sig.intersection_2.head1} />
                <SignalHeadHousing title="I2 Head 2" pins="D11 / D12 / D13" state={sig.intersection_2.head2} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] font-mono text-slate-400">
            <span>Host Mode: <b className="text-slate-200">{mode}</b></span>
            <span>Watchdog: <b className={hardwareStatus?.watchdog_ok ? 'text-emerald-400' : 'text-amber-400'}>{hardwareStatus?.watchdog_ok ? 'OK' : 'TIMEOUT / UNLINKED'}</b></span>
          </div>
        </div>
      </div>

      {/* ROW 3 — TRAFFIC INTELLIGENCE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          { title: 'Intersection 1 Metrics', badge: i1m.condition, accent: 'text-amber-400', data: i1m },
          { title: 'Intersection 2 Metrics', badge: i2m.condition, accent: 'text-emerald-400', data: i2m },
        ].map((card) => (
          <div key={card.title} className="bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className={`text-xs font-semibold uppercase tracking-wide m-0 ${card.accent}`}>
                {card.title}
              </h3>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${conditionBadge(card.badge)}`}>
                {card.badge}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="bg-[#090d16] border border-slate-800 rounded p-2">
                <span className="text-[10px] text-slate-400 block">Vehicles</span>
                <span className="font-mono font-bold text-sm text-white">{card.data.vehicle_count}</span>
              </div>
              <div className="bg-[#090d16] border border-slate-800 rounded p-2">
                <span className="text-[10px] text-slate-400 block">Queue Len</span>
                <span className="font-mono font-bold text-sm text-white">{card.data.queue_length} veh</span>
              </div>
              <div className="bg-[#090d16] border border-slate-800 rounded p-2">
                <span className="text-[10px] text-slate-400 block">Density</span>
                <span className="font-mono font-bold text-sm text-white">{card.data.traffic_density}</span>
              </div>
              <div className="bg-[#090d16] border border-slate-800 rounded p-2">
                <span className="text-[10px] text-slate-400 block">Arrival Rate</span>
                <span className="font-mono font-bold text-sm text-cyan-400">{card.data.arrival_rate_vpm}/m</span>
              </div>
              <div className="bg-[#090d16] border border-slate-800 rounded p-2 col-span-2">
                <span className="text-[10px] text-slate-400 block">Est. Waiting Time</span>
                <span className="font-mono font-bold text-sm text-white">{card.data.estimated_wait_s} s</span>
              </div>
            </div>
          </div>
        ))}

        {/* Connecting Road & Arrival Prediction */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide m-0 text-cyan-400">
              Connecting Road & Arrival
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono border bg-cyan-500/15 text-cyan-400 border-cyan-500/30">
              {cv.greenwave_status || 'IDLE'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="bg-[#090d16] border border-slate-800 rounded p-2">
              <span className="text-[10px] text-slate-400 block">Detected on Link</span>
              <span className="font-mono font-bold text-sm text-white">{cv.connecting_road_count ?? 0} veh</span>
            </div>
            <div className="bg-[#090d16] border border-slate-800 rounded p-2">
              <span className="text-[10px] text-slate-400 block">Travel Direction</span>
              <span className="font-mono font-bold text-xs text-cyan-400">{cv.dominant_direction || 'UNKNOWN'}</span>
            </div>
            <div className="bg-[#090d16] border border-slate-800 rounded p-2 col-span-2">
              <span className="text-[10px] text-slate-400 block">Predicted Arrival at Intersection 2</span>
              <span className={`font-mono font-bold text-sm ${cv.predicted_arrival_s !== null ? 'text-emerald-400' : 'text-amber-400'}`}>
                {cv.predicted_arrival_s !== null && cv.predicted_arrival_s !== undefined
                  ? `${cv.predicted_arrival_s} s (Predicted)`
                  : 'NOT CALIBRATED'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 4 — CONTROL, TIMING DECISIONS, HARDWARE DIAGNOSTICS & LOGS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Manual & AI Mode Controls + Emergency Stop */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide m-0 flex items-center gap-1.5 text-white">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Mode & Signal Control
            </h3>
            <button
              onClick={triggerEmergencyStop}
              className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <AlertOctagon className="w-3.5 h-3.5" /> EMERGENCY STOP
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['MANUAL', 'AI'] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  if (mode !== m) setPendingModeConfirm(m);
                }}
                className={`py-2 rounded-md text-xs font-semibold border cursor-pointer ${
                  mode === m
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-[#090d16] text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {m} MODE
              </button>
            ))}
          </div>

          {pendingModeConfirm && (
            <div className="p-2.5 rounded-md bg-amber-950/50 border border-amber-700 text-xs space-y-2">
              <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Confirm switch to {pendingModeConfirm} MODE?
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => confirmOperatingMode(pendingModeConfirm)}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setPendingModeConfirm(null)}
                  className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Manual Intersection Controls */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="p-2.5 rounded-md bg-[#090d16] border border-slate-800 space-y-1.5">
              <span className="text-[11px] font-semibold text-amber-400 block">Intersection 1</span>
              <div className="flex flex-col gap-1">
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('H1_GREEN', 'ALL_RED')}
                  className="py-1 rounded bg-emerald-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Head 1 Green
                </button>
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('H2_GREEN', 'ALL_RED')}
                  className="py-1 rounded bg-cyan-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Head 2 Green
                </button>
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('ALL_RED', 'ALL_RED')}
                  className="py-1 rounded bg-rose-700 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  All Red
                </button>
              </div>
            </div>

            <div className="p-2.5 rounded-md bg-[#090d16] border border-slate-800 space-y-1.5">
              <span className="text-[11px] font-semibold text-emerald-400 block">Intersection 2</span>
              <div className="flex flex-col gap-1">
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('ALL_RED', 'H1_GREEN')}
                  className="py-1 rounded bg-emerald-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Head 1 Green
                </button>
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('ALL_RED', 'H2_GREEN')}
                  className="py-1 rounded bg-cyan-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Head 2 Green
                </button>
                <button
                  disabled={mode !== 'MANUAL'}
                  onClick={() => sendManualSignal('ALL_RED', 'ALL_RED')}
                  className="py-1 rounded bg-rose-700 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer"
                >
                  All Red
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Signal Coordination & AI Timing Decisions */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide m-0 text-white">
              Timing Decisions & Strategy
            </h3>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="px-2 py-1 rounded text-[11px] bg-[#090d16] border border-slate-700 text-cyan-400 font-mono"
            >
              <option value="FIXED_TIME">FIXED TIME</option>
              <option value="ADAPTIVE_TRAFFIC">ADAPTIVE TRAFFIC</option>
              <option value="PREDICTIVE_GREEN_WAVE">PREDICTIVE GREEN WAVE</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 rounded bg-[#090d16] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Proposed Green I1 (Predicted)</span>
              <span className="font-mono font-bold text-white">{(cv.recommended_g1_ms || 8000) / 1000} s</span>
            </div>
            <div className="p-2 rounded bg-[#090d16] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Proposed Green I2 (Predicted)</span>
              <span className="font-mono font-bold text-white">{(cv.recommended_g2_ms || 8000) / 1000} s</span>
            </div>
            <div className="p-2 rounded bg-[#090d16] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Yellow / All-Red (Configured)</span>
              <span className="font-mono font-bold text-slate-300">2.5s / 1.5s</span>
            </div>
            <div className="p-2 rounded bg-[#090d16] border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Arrival (Measured/Cal)</span>
              <span className="font-mono font-bold text-amber-400">
                {cv.predicted_arrival_s !== null ? `${cv.predicted_arrival_s}s` : 'NOT CALIBRATED'}
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded bg-[#090d16] border border-slate-800 text-xs space-y-1">
            <span className="text-[10px] font-mono uppercase text-cyan-400 block">Decision Rationale</span>
            <p className="m-0 text-slate-300 text-[11px] leading-relaxed">
              {cv.decision_reason || 'Awaiting live detections.'}
            </p>
          </div>
        </div>

        {/* Hardware Diagnostics & 12-LED Controls */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide m-0 flex items-center gap-1.5 text-white">
            <Activity className="w-3.5 h-3.5 text-emerald-400" /> Hardware Diagnostics (12 LEDs)
          </h3>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={nodemcuUrlInput}
              onChange={(e) => setNodemcuUrlInput(e.target.value)}
              className="flex-1 px-2.5 py-1 rounded text-xs bg-[#090d16] border border-slate-700 font-mono"
            />
            <button
              onClick={saveNodemcuUrl}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer flex items-center gap-1"
            >
              <CheckCircle2 className="w-3 h-3" /> Save
            </button>
            <button
              onClick={testNodemcuConnection}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              Test
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono bg-[#090d16] border border-slate-800 rounded p-2">
            <span>RSSI: <b>{hardwareStatus?.nodemcu_rssi !== null && hardwareStatus?.nodemcu_rssi !== undefined ? `${hardwareStatus.nodemcu_rssi} dBm` : 'N/A'}</b></span>
            <span>Last RX: <b>{hardwareStatus?.last_uno_rx_age_ms !== null && hardwareStatus?.last_uno_rx_age_ms !== undefined ? `${hardwareStatus.last_uno_rx_age_ms} ms` : 'N/A'}</b></span>
            <span className="truncate col-span-2">STATE: <b>{hardwareStatus?.last_state || 'NONE'}</b></span>
            <span className="truncate col-span-2">ACK: <b>{hardwareStatus?.last_ack || 'NONE'}</b></span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {LED_GROUPS.map((grp) => (
              <div key={grp.group} className="p-2 rounded bg-[#090d16] border border-slate-800 space-y-1">
                <span className="text-[10px] font-mono text-slate-400 block">{grp.group}</span>
                <div className="flex gap-1">
                  {grp.leds.map((led) => (
                    <button
                      key={led.idx}
                      onClick={() => triggerLedTest(led.idx)}
                      className="flex-1 py-1 rounded text-[10px] font-mono bg-slate-800 hover:bg-cyan-600 text-slate-200 cursor-pointer"
                      title={`${grp.group} ${led.label} (${led.pin})`}
                    >
                      {led.pin}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => triggerLedTest(-1)}
            className="w-full py-1 rounded text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Exit LED Test Mode
          </button>
        </div>
      </div>

      {/* BOTTOM STRIP — EVENT & HARDWARE LOGS + OPTIONAL REGIONS */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-lg p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide m-0 text-white">
            Hardware & System Event Log
          </h3>
          <button
            onClick={() => setShowRegions((v) => !v)}
            className="text-[11px] font-semibold text-cyan-400 flex items-center gap-1 cursor-pointer"
          >
            {showRegions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Normalized Regions Config
          </button>
        </div>

        <div className="max-h-28 overflow-y-auto p-2.5 rounded bg-[#090d16] border border-slate-800 text-[11px] font-mono text-slate-300 space-y-1">
          {(hardwareStatus?.integration_log || []).slice().reverse().map((entry: any, idx: number) => (
            <div key={idx} className="truncate">
              <span className="text-slate-500">[{entry.level}]</span> {entry.message}
            </div>
          ))}
        </div>

        {showRegions && (
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <textarea
              rows={5}
              value={roiJson}
              onChange={(e) => setRoiJson(e.target.value)}
              className="w-full p-2 rounded text-[11px] font-mono bg-[#090d16] text-slate-200 border border-slate-800"
            />
            <button
              onClick={saveCustomRegions}
              className="px-3 py-1.5 rounded text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
            >
              Save Region Config
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
