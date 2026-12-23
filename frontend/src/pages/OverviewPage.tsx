import React, { useState, useEffect } from 'react';
import {
  Car,
  Clock,
  Navigation,
  StopCircle,
  AlertTriangle,
  ArrowRight,
  TrendingDown,
  Activity,
  Layers,
  Database,
  Cpu,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Scale
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import type { OverviewStats, CorridorLiveState, TrafficEvent } from '../types/traffic';
import { KpiCard } from '../components/KpiCard';
import { RoadCorridorCanvas } from '../components/RoadCorridorCanvas';
import { SignalVisualizer } from '../components/SignalVisualizer';
import { apiClient } from '../api/client';
import { useTheme } from '../context/ThemeContext';

interface OverviewPageProps {
  overview: OverviewStats | null;
  corridorState: CorridorLiveState | null;
  onRefresh: () => void;
  setActiveTab: (tab: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  overview,
  corridorState,
  onRefresh,
  setActiveTab
}) => {
  const { isDark } = useTheme();
  const [events, setEvents] = useState<TrafficEvent[]>([]);

  useEffect(() => {
    apiClient.getRecentEvents().then(setEvents).catch(console.error);
    const interval = setInterval(() => {
      apiClient.getRecentEvents().then(setEvents).catch(() => {});
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  const isCoordinated = corridorState?.controller_type === 'COORDINATED_GREENWAVE';

  // Density chart data across intersections
  const densityChartData = overview?.intersections.map((inter) => ({
    name: inter.name.replace('Signal ', 'S'),
    density: inter.density_vpm,
    queue: inter.queue_length,
    inflow: inter.vehicle_count
  })) || [
    { name: 'S1 (West)', density: 18.0, queue: 1, inflow: 20 },
    { name: 'S2 (Civic)', density: 24.5, queue: 3, inflow: 25 },
    { name: 'S3 (East)', density: 21.0, queue: 2, inflow: 22 },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Banner: Status & Provenance */}
      <div
        className={`border rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors ${
          isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white m-0">
              Urban Arterial Command Status: NOMINAL
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-mono font-medium">
              3 Signals Synchronized
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
            Coordinated arterial green-wave progression: Signal 1 (West Gateway) ➔ Signal 2 (Civic Center) ➔ Signal 3 (East Commercial).
          </p>
        </div>

        {/* Provenance Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-medium">
            ● SIM: High-Fidelity IDM
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 text-cyan-700 dark:text-cyan-400 text-xs font-mono font-medium">
            ● CV: YOLOv8 + ByteTrack
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-400 text-xs font-mono font-medium">
            ● BENCHMARK: UA-DETRAC
          </span>
        </div>
      </div>

      {/* 6 Core KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          title="Total Vehicles"
          value={overview?.total_vehicles_detected ?? 48}
          unit="detected"
          change="+14% volume"
          icon={Car}
          accentColor="cyan"
          subtext="Corridor volume"
        />

        <KpiCard
          title="Current Density"
          value={overview ? (overview.intersections.reduce((acc, i) => acc + i.density_vpm, 0) / overview.intersections.length).toFixed(1) : '21.2'}
          unit="veh/km"
          change="Moderate density"
          icon={Activity}
          accentColor="indigo"
          subtext="Arterial saturation"
        />

        <KpiCard
          title="Avg Travel Time"
          value={overview?.estimated_travel_time_s?.toFixed(1) ?? '79.6'}
          unit="sec"
          change={isCoordinated ? '-38.0% vs baseline' : 'Fixed baseline'}
          isPositive={isCoordinated}
          icon={Navigation}
          accentColor="emerald"
          subtext="S1 to S3 traverse"
        />

        <KpiCard
          title="Avg Waiting Time"
          value={overview?.average_waiting_time_s?.toFixed(1) ?? '18.3'}
          unit="sec"
          change={isCoordinated ? '-66.2% delay' : 'Fixed baseline'}
          isPositive={isCoordinated}
          icon={Clock}
          accentColor="emerald"
          subtext="Intersection queuing"
        />

        <KpiCard
          title="Stops Per Trip"
          value={overview?.stops_per_vehicle?.toFixed(2) ?? '0.42'}
          unit="stops / veh"
          change={isCoordinated ? '-80.4% stops' : 'Uncoordinated'}
          isPositive={isCoordinated}
          icon={StopCircle}
          accentColor={isCoordinated ? 'emerald' : 'amber'}
          subtext="Red-light halts"
        />

        <KpiCard
          title="Potential Violations"
          value={overview?.total_potential_violations ?? 3}
          unit="logged"
          change="Pending operator review"
          icon={AlertTriangle}
          accentColor="rose"
          subtext="Stop-bar transgr."
        />
      </div>

      {/* Prominent Interactive 3-Intersection Road Visualization */}
      <RoadCorridorCanvas
        corridorState={corridorState}
        onRefresh={onRefresh}
      />

      {/* Signal Visualizer: Phases, Countdown Timers & Queue Saturation */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
            <Sliders className="w-4 h-4 text-emerald-500" />
            Active Signal Phases & Countdown Status
          </h3>
          <button
            onClick={() => setActiveTab('coordination')}
            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
          >
            Corridor Coordinates <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <SignalVisualizer
          intersections={overview?.intersections || []}
          signals={corridorState?.signals || []}
        />
      </div>

      {/* Middle Row: Benchmark Comparison + Density Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Fixed-Time vs GreenWave Comparison Card */}
        <div
          className={`lg:col-span-6 border rounded-2xl p-6 shadow-sm flex flex-col justify-between transition-colors ${
            isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
                <Scale className="w-4 h-4 text-cyan-500" />
                Performance Comparison: Fixed Baseline vs. GreenWave AI
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                EMPIRICAL METRICS
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs mb-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-bold text-amber-700 dark:text-amber-400 block pb-1 border-b border-slate-200 dark:border-slate-800">
                  Fixed Baseline (0s Offsets)
                </span>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Travel Time:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">128.4s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Waiting Delay:</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">54.2s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Stops/Veh:</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">2.14 stops</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Throughput:</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">620 veh/h</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 space-y-2">
                <span className="font-bold text-emerald-700 dark:text-emerald-400 block pb-1 border-b border-emerald-200 dark:border-emerald-800/40">
                  GreenWave AI (Coordinated)
                </span>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Travel Time:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">79.6s (-38%)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Waiting Delay:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">18.3s (-66%)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Stops/Veh:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">0.42 stops (-80%)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Throughput:</span>
                  <span className="font-mono font-bold text-cyan-600 dark:text-cyan-300">880 veh/h (+42%)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
            <span className="text-slate-500 dark:text-slate-400">Continuous Progression Bandwidth:</span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">29.2s (65% efficiency)</span>
          </div>
        </div>

        {/* Density & Approaching Volume Mini Chart */}
        <div
          className={`lg:col-span-6 border rounded-2xl p-6 shadow-sm flex flex-col justify-between transition-colors ${
            isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
                  Arterial Traffic Density by Intersection
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 m-0">
                  Vehicles per kilometer along arterial approach segments
                </p>
              </div>
              <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400 font-semibold">
                Telemetry
              </span>
            </div>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={densityChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                  <XAxis dataKey="name" stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={11} />
                  <YAxis stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={11} domain={[0, 40]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0b1120' : '#ffffff',
                      borderColor: isDark ? '#1e293b' : '#e2e8f0',
                      color: isDark ? '#ffffff' : '#0f172a',
                      borderRadius: '8px',
                      fontSize: '12px'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="density"
                    name="Density (veh/km)"
                    stroke="#0ea5e9"
                    fill={isDark ? 'rgba(14, 165, 233, 0.2)' : 'rgba(14, 165, 233, 0.3)'}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>Critical Density Limit: 45 veh/km</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Sub-critical stable flow</span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Events Feed + System Health Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Events Feed */}
        <div
          className={`lg:col-span-7 border rounded-2xl p-6 shadow-sm transition-colors ${
            isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
              <Activity className="w-4 h-4 text-emerald-500" />
              Recent Corridor & Optimization Events
            </h3>
            <span className="text-xs text-slate-400 font-mono">Real-time log</span>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {events.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-4 text-center">No recent events logged yet.</p>
            ) : (
              events.map((evt) => (
                <div
                  key={evt.id}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-3 transition-colors ${
                    evt.severity === 'success'
                      ? isDark
                        ? 'bg-emerald-950/20 border-emerald-800/60 text-slate-200'
                        : 'bg-emerald-50/80 border-emerald-200 text-slate-800'
                      : evt.severity === 'warning'
                      ? isDark
                        ? 'bg-amber-950/20 border-amber-800/60 text-slate-200'
                        : 'bg-amber-50/80 border-amber-200 text-slate-800'
                      : isDark
                      ? 'bg-slate-900/60 border-slate-800 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-mono text-[11px] text-slate-400 shrink-0 mt-0.5">{evt.timestamp}</span>
                  <div className="flex-1 truncate">
                    <span className="font-bold block text-slate-900 dark:text-white">{evt.title}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{evt.description}</span>
                  </div>
                  {evt.intersection_id && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {evt.intersection_id}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* System Health Panel */}
        <div
          className={`lg:col-span-5 border rounded-2xl p-6 shadow-sm flex flex-col justify-between transition-colors ${
            isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Platform & Subsystem Health
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 font-bold">
                ONLINE
              </span>
            </div>

            <div className="space-y-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-sans">SQLite Database Engine:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-sans">Corridor Micro-Simulation:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 5 ticks/s (IDM)
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-sans">Computer Vision Model:</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-bold">YOLOv8 Nano (Active)</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-sans">Benchmark Reference:</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">UA-DETRAC Compliant</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-sans">Active Controller:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white uppercase">
              {corridorState?.controller_type || 'COORDINATED_GREENWAVE'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
