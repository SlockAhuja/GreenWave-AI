import React, { useRef, useEffect, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
  Layers,
  Gauge
} from 'lucide-react';
import { CorridorLiveState, SimulationConfig } from '../types/traffic';
import { apiClient } from '../api/client';
import { useTheme } from '../context/ThemeContext';

interface RoadCorridorCanvasProps {
  corridorState: CorridorLiveState | null;
  onRefresh: () => void;
}

export const RoadCorridorCanvas: React.FC<RoadCorridorCanvasProps> = ({
  corridorState,
  onRefresh
}) => {
  const { isDark } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [controllerMode, setControllerMode] = useState<'COORDINATED_GREENWAVE' | 'FIXED_TIME'>('COORDINATED_GREENWAVE');
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1.0);
  const [scenario, setScenario] = useState<string>('BALANCED_TRAFFIC');
  const [distS1S2, setDistS1S2] = useState<number>(400);
  const [distS2S3, setDistS2S3] = useState<number>(450);
  const [speedLimit, setSpeedLimit] = useState<number>(40);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [canvasDimensions, setCanvasDimensions] = useState<{ width: number; height: number }>({ width: 980, height: 340 });

  // Sync state if backend controller changes
  useEffect(() => {
    if (corridorState?.controller_type) {
      setControllerMode(corridorState.controller_type);
    }
  }, [corridorState?.controller_type]);

  // Handle dynamic container resizing
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const w = containerRef.current.clientWidth || 980;
        setCanvasDimensions({ width: w, height: 340 });
      }
    };
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  const handleToggleController = async (mode: 'COORDINATED_GREENWAVE' | 'FIXED_TIME') => {
    setControllerMode(mode);
    setIsUpdating(true);
    try {
      await apiClient.updateSimulationConfig({
        controller_type: mode,
        scenario,
        distance_s1_s2_m: distS1S2,
        distance_s2_s3_m: distS2S3,
        speed_limit_kmh: speedLimit,
        speed_factor: speedMultiplier
      });
      onRefresh();
    } catch (e) {
      console.error(e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStart = async () => {
    await apiClient.startSimulation();
    onRefresh();
  };

  const handlePause = async () => {
    await apiClient.stopSimulation();
    onRefresh();
  };

  const handleReset = async () => {
    await apiClient.resetSimulation();
    onRefresh();
  };

  const handleStep = async () => {
    await apiClient.stepSimulation();
    onRefresh();
  };

  const handleSpeedFactor = async (factor: number) => {
    setSpeedMultiplier(factor);
    await apiClient.updateSimulationConfig({
      controller_type: controllerMode,
      scenario,
      distance_s1_s2_m: distS1S2,
      distance_s2_s3_m: distS2S3,
      speed_limit_kmh: speedLimit,
      speed_factor: factor
    });
    onRefresh();
  };

  const handleConfigChange = async (newS1S2: number, newS2S3: number, newSpeed: number) => {
    setDistS1S2(newS1S2);
    setDistS2S3(newS2S3);
    setSpeedLimit(newSpeed);
    await apiClient.updateSimulationConfig({
      controller_type: controllerMode,
      scenario,
      distance_s1_s2_m: newS1S2,
      distance_s2_s3_m: newS2S3,
      speed_limit_kmh: newSpeed,
      speed_factor: speedMultiplier
    });
    onRefresh();
  };

  const handleScenarioChange = async (newScenario: string) => {
    setScenario(newScenario);
    let inflow = 720;
    if (newScenario === 'MORNING_RUSH') inflow = 1100;
    if (newScenario === 'CONGESTED_PLATOON') inflow = 950;

    await apiClient.updateSimulationConfig({
      controller_type: controllerMode,
      scenario: newScenario,
      inflow_rate_vph: inflow,
      distance_s1_s2_m: distS1S2,
      distance_s2_s3_m: distS2S3,
      speed_limit_kmh: speedLimit,
      speed_factor: speedMultiplier
    });
    onRefresh();
  };

  // Canvas drawing loop (theme-aware)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvasDimensions.width;
    const height = canvasDimensions.height;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // 1. Clear background based on active theme
    ctx.fillStyle = isDark ? '#0b1120' : '#f1f5f9';
    ctx.fillRect(0, 0, width, height);

    // 2. Geometry calculations
    const totalSimMeters = 200 + distS1S2 + distS2S3 + 250;
    const scaleX = (m: number) => 40 + (m / totalSimMeters) * (width - 80);

    const s1X = scaleX(200);
    const s2X = scaleX(200 + distS1S2);
    const s3X = scaleX(200 + distS1S2 + distS2S3);
    const signalPositions = [s1X, s2X, s3X];

    const roadY = 160;
    const roadHeight = 72;
    const laneHeight = roadHeight / 2;

    // 3. Draw Cross Streets at each intersection
    signalPositions.forEach((sx) => {
      ctx.fillStyle = isDark ? '#1e293b' : '#e2e8f0';
      ctx.fillRect(sx - 24, 40, 48, height - 70);

      // Crosswalk striping
      ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(255, 255, 255, 0.8)';
      for (let cy = 45; cy < height - 40; cy += 12) {
        if (cy < roadY - 10 || cy > roadY + roadHeight + 10) {
          ctx.fillRect(sx - 18, cy, 36, 4);
        }
      }
    });

    // 4. Draw Main Arterial Roadway
    ctx.fillStyle = isDark ? '#131b2e' : '#334155';
    ctx.fillRect(20, roadY, width - 40, roadHeight);

    // Curbs
    ctx.strokeStyle = isDark ? '#334155' : '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, roadY);
    ctx.lineTo(width - 20, roadY);
    ctx.moveTo(20, roadY + roadHeight);
    ctx.lineTo(width - 20, roadY + roadHeight);
    ctx.stroke();

    // Center lane dashed divider
    ctx.strokeStyle = isDark ? '#64748b' : '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(20, roadY + laneHeight);
    ctx.lineTo(width - 20, roadY + laneHeight);
    ctx.stroke();
    ctx.setLineDash([]); // Reset dash

    // 5. Draw Green Wave Progression Platoon Band (when coordinated)
    if (controllerMode === 'COORDINATED_GREENWAVE') {
      const grad = ctx.createLinearGradient(s1X, roadY, s3X, roadY);
      if (isDark) {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
        grad.addColorStop(0.5, 'rgba(16, 185, 129, 0.28)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.16)');
      } else {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.25)');
        grad.addColorStop(0.5, 'rgba(16, 185, 129, 0.38)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.25)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(s1X, roadY, s3X - s1X, roadHeight);

      // Progression flow lines
      ctx.strokeStyle = isDark ? 'rgba(16, 185, 129, 0.5)' : 'rgba(16, 185, 129, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(s1X, roadY + 8);
      ctx.lineTo(s3X, roadY + 8);
      ctx.moveTo(s1X, roadY + roadHeight - 8);
      ctx.lineTo(s3X, roadY + roadHeight - 8);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 6. Draw Distance & Progression Time Labels
    const drawDistanceTag = (x1: number, x2: number, distM: number) => {
      const midX = (x1 + x2) / 2;
      const travelTime = (distM / (speedLimit / 3.6)).toFixed(1);

      ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 + 20, roadY - 14);
      ctx.lineTo(x2 - 20, roadY - 14);
      ctx.stroke();

      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.strokeStyle = isDark ? '#1e293b' : '#cbd5e1';
      const labelW = 124;
      ctx.fillRect(midX - labelW / 2, roadY - 26, labelW, 20);
      ctx.strokeRect(midX - labelW / 2, roadY - 26, labelW, 20);

      ctx.fillStyle = isDark ? '#94a3b8' : '#334155';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${distM}m (t ≈ ${travelTime}s)`, midX, roadY - 13);
    };

    drawDistanceTag(s1X, s2X, distS1S2);
    drawDistanceTag(s2X, s3X, distS2S3);

    // 7. Draw Intersections: Stop Bars, Signal Heads & Badges
    const signals = corridorState?.signals || [];
    signalPositions.forEach((sx, idx) => {
      const sig = signals[idx] || { phase: 'GREEN', time_remaining: 35.0, offset_s: idx * 30 };
      const phase = sig.phase;
      const phaseColor =
        phase === 'GREEN' ? '#10b981' : phase === 'YELLOW' ? '#f59e0b' : '#ef4444';

      // Solid Stop Bar
      ctx.strokeStyle = phase === 'RED' ? '#ef4444' : '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx - 24, roadY);
      ctx.lineTo(sx - 24, roadY + roadHeight);
      ctx.stroke();

      // Intersection Tag Box Above
      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.strokeStyle = isDark ? '#1e293b' : '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.fillRect(sx - 55, 10, 110, 52);
      ctx.strokeRect(sx - 55, 10, 110, 52);

      // Title
      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Signal ${idx + 1}`, sx, 25);

      // Offset badge
      ctx.fillStyle = isDark ? '#64748b' : '#64748b';
      ctx.font = '9px monospace';
      ctx.fillText(`Offset: ${sig.offset_s.toFixed(1)}s`, sx, 38);

      // Phase & Countdown
      ctx.fillStyle = phaseColor;
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`${phase} (${sig.time_remaining.toFixed(1)}s)`, sx, 52);

      // Physical 3-Aspect Traffic Signal Head Graphic
      const sigBoxX = sx - 12;
      const sigBoxY = roadY - 45;
      ctx.fillStyle = '#020617';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.fillRect(sigBoxX, sigBoxY, 24, 28);
      ctx.strokeRect(sigBoxX, sigBoxY, 24, 28);

      // Red Lamp
      ctx.fillStyle = phase === 'RED' ? '#ef4444' : '#331010';
      ctx.beginPath();
      ctx.arc(sx, sigBoxY + 6, 4, 0, Math.PI * 2);
      ctx.fill();

      // Amber Lamp
      ctx.fillStyle = phase === 'YELLOW' ? '#f59e0b' : '#332510';
      ctx.beginPath();
      ctx.arc(sx, sigBoxY + 14, 4, 0, Math.PI * 2);
      ctx.fill();

      // Green Lamp
      ctx.fillStyle = phase === 'GREEN' ? '#10b981' : '#103320';
      ctx.beginPath();
      ctx.arc(sx, sigBoxY + 22, 4, 0, Math.PI * 2);
      ctx.fill();

      // Active Lamp Aura
      if (phase === 'GREEN') {
        ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.45)' : 'rgba(16, 185, 129, 0.35)';
        ctx.beginPath();
        ctx.arc(sx, sigBoxY + 22, 9, 0, Math.PI * 2);
        ctx.fill();
      } else if (phase === 'RED') {
        ctx.fillStyle = isDark ? 'rgba(239, 68, 68, 0.45)' : 'rgba(239, 68, 68, 0.35)';
        ctx.beginPath();
        ctx.arc(sx, sigBoxY + 6, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 8. Draw Vehicles
    const vehicles = corridorState?.vehicles || [];
    vehicles.forEach((v) => {
      const vx = scaleX(v.position_m);
      if (vx < 10 || vx > width - 10) return;

      const vy = v.lane === 1 ? roadY + 8 : roadY + laneHeight + 8;
      const vLength = v.vehicle_class === 'bus' ? 24 : (v.vehicle_class === 'van' ? 18 : 14);
      const vWidth = 10;

      // Color scheme
      let bodyColor = '#38bdf8'; // car: cyan
      if (v.vehicle_class === 'bus') bodyColor = '#34d399'; // bus: emerald
      if (v.vehicle_class === 'van') bodyColor = '#fbbf24'; // van: amber
      if (v.vehicle_class === 'motorcycle') bodyColor = '#c084fc'; // motorcycle: purple

      // Headlight glow if moving forward
      if (v.speed_kmh > 4) {
        ctx.fillStyle = isDark ? 'rgba(255, 255, 200, 0.14)' : 'rgba(255, 255, 200, 0.3)';
        ctx.beginPath();
        ctx.moveTo(vx + vLength, vy + vWidth / 2);
        ctx.lineTo(vx + vLength + 22, vy - 4);
        ctx.lineTo(vx + vLength + 22, vy + vWidth + 4);
        ctx.closePath();
        ctx.fill();
      }

      // Vehicle Body
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.roundRect(vx, vy, vLength, vWidth, 3);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Windshield
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(vx + vLength - 5, vy + 2, 2.5, vWidth - 4);

      // Brake Lights (glowing red if stopped or braking hard)
      if (v.is_stopped || v.acceleration_mps2 < -1.0) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(vx - 2, vy + 1, 2, 2);
        ctx.fillRect(vx - 2, vy + vWidth - 3, 2, 2);
      }

      // Mini speed indicator above vehicle
      ctx.fillStyle = isDark ? '#cbd5e1' : '#f8fafc';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${v.speed_kmh.toFixed(0)}`, vx + vLength / 2, vy - 3);
    });

    // 9. Flow Direction Arrow & Labels
    ctx.fillStyle = isDark ? '#475569' : '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EASTBOUND ARTERIAL PROGRESSION  ══════════════════════════════════════════════════════════►', width / 2, roadY + roadHeight + 24);

    // Legend
    ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Legend:  ■ Car  ■ Bus  ■ Van  ■ Motorcycle  |  Red Stop Line: Signal Control Zone', 40, height - 12);
  }, [corridorState, distS1S2, distS2S3, speedLimit, controllerMode, isDark, canvasDimensions]);

  return (
    <div
      ref={containerRef}
      className={`border rounded-2xl p-4 lg:p-6 shadow-sm transition-colors duration-200 ${
        isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
      }`}
    >
      {/* Top Header: Title, Scenario Preset & Controller Switcher */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base lg:text-lg font-bold text-slate-900 dark:text-white m-0">
              3-Intersection Arterial Road Corridor
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-medium border border-slate-300 dark:border-slate-700">
              Signal 1 ➔ Signal 2 ➔ Signal 3
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 m-0">
            Micro-simulation driven by the Intelligent Driver Model (IDM) with platoon dispersion and dynamic offsets.
          </p>
        </div>

        {/* Right side controls: Scenario Preset & Controller Mode */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Scenario Selector */}
          <select
            value={scenario}
            onChange={(e) => handleScenarioChange(e.target.value)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                : 'bg-slate-50 border-slate-300 text-slate-800 hover:border-slate-400'
            }`}
            aria-label="Simulation scenario preset"
          >
            <option value="BALANCED_TRAFFIC">Scenario: Balanced Flow (720 veh/h)</option>
            <option value="MORNING_RUSH">Scenario: Morning Rush Inflow (1100 veh/h)</option>
            <option value="CONGESTED_PLATOON">Scenario: Congested Platoon (950 veh/h)</option>
          </select>

          {/* Controller Switcher */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              onClick={() => handleToggleController('COORDINATED_GREENWAVE')}
              disabled={isUpdating}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                controllerMode === 'COORDINATED_GREENWAVE'
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 glow-green'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              GreenWave Coordinated
            </button>
            <button
              onClick={() => handleToggleController('FIXED_TIME')}
              disabled={isUpdating}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                controllerMode === 'FIXED_TIME'
                  ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400/40'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Fixed Baseline (0s)
            </button>
          </div>
        </div>
      </div>

      {/* Main Canvas Viewport */}
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800/80 overflow-hidden mb-4">
        <canvas
          ref={canvasRef}
          className="w-full h-[320px] lg:h-[340px] block cursor-crosshair"
        />

        {/* Floating Live KPI Overlays */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 shadow-xs">
            Active Vehicles: <span className="text-emerald-600 dark:text-emerald-400 font-bold">{corridorState?.active_vehicle_count ?? 0}</span>
          </div>
          <div className="px-2.5 py-1 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 shadow-xs">
            Sim Time: <span className="text-cyan-600 dark:text-cyan-400 font-bold">{corridorState?.simulation_time_s?.toFixed(1) ?? 0}s</span>
          </div>
          {controllerMode === 'COORDINATED_GREENWAVE' && (
            <div className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 text-[11px] font-mono text-emerald-800 dark:text-emerald-300 flex items-center gap-1 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Green Band: {corridorState?.progression_bandwidth_s ?? 29.2}s
            </div>
          )}
        </div>
      </div>

      {/* Control Bar & Parameters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pt-2">
        {/* Playback Controls */}
        <div className="lg:col-span-4 flex items-center gap-2">
          {corridorState?.simulation_running ? (
            <button
              onClick={handlePause}
              className="flex-1 py-2 px-3 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-400/40 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Pause className="w-4 h-4" /> Pause
            </button>
          ) : (
            <button
              onClick={handleStart}
              className="flex-1 py-2 px-3 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer glow-green"
            >
              <Play className="w-4 h-4" /> Run Simulation
            </button>
          )}

          <button
            onClick={handleStep}
            className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all cursor-pointer border ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
            }`}
            title="Advance 1 step (0.2s)"
          >
            <ChevronRight className="w-4 h-4" /> Step
          </button>

          <button
            onClick={handleReset}
            className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1 transition-all cursor-pointer border ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
            }`}
            title="Reset corridor"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>

          {/* Speed Multipliers */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5">
            {[1.0, 2.0, 5.0].map((s) => (
              <button
                key={s}
                onClick={() => handleSpeedFactor(s)}
                className={`px-2 py-1 text-[11px] font-mono rounded-lg transition-all cursor-pointer ${
                  speedMultiplier === s
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        {/* Geometry & Speed Sliders */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 p-3 rounded-xl">
          {/* Signal 1 to 2 Distance */}
          <div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              <span>S1 ➔ S2 Distance</span>
              <span className="font-mono text-slate-900 dark:text-white font-semibold">{distS1S2}m</span>
            </div>
            <input
              type="range"
              min="300"
              max="650"
              step="25"
              value={distS1S2}
              onChange={(e) => handleConfigChange(Number(e.target.value), distS2S3, speedLimit)}
              className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>

          {/* Signal 2 to 3 Distance */}
          <div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              <span>S2 ➔ S3 Distance</span>
              <span className="font-mono text-slate-900 dark:text-white font-semibold">{distS2S3}m</span>
            </div>
            <input
              type="range"
              min="300"
              max="650"
              step="25"
              value={distS2S3}
              onChange={(e) => handleConfigChange(distS1S2, Number(e.target.value), speedLimit)}
              className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>

          {/* Progression Speed */}
          <div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              <span>Progression Speed</span>
              <span className="font-mono text-slate-900 dark:text-white font-semibold">{speedLimit} km/h</span>
            </div>
            <input
              type="range"
              min="25"
              max="60"
              step="5"
              value={speedLimit}
              onChange={(e) => handleConfigChange(distS1S2, distS2S3, Number(e.target.value))}
              className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
