import React from 'react';
import { CorridorLiveState, Intersection } from '../types/traffic';
import { RoadCorridorCanvas } from '../components/RoadCorridorCanvas';
import { SignalVisualizer } from '../components/SignalVisualizer';
import { Sliders, Car, ArrowRight, Gauge, Layers } from 'lucide-react';

interface SignalCoordinationPageProps {
  corridorState: CorridorLiveState | null;
  intersections: Intersection[];
  onRefresh: () => void;
}

export const SignalCoordinationPage: React.FC<SignalCoordinationPageProps> = ({
  corridorState,
  intersections,
  onRefresh
}) => {
  return (
    <div className="space-y-6">
      {/* Visual Road Corridor Canvas with Multi-Intersection Physics */}
      <RoadCorridorCanvas
        corridorState={corridorState}
        onRefresh={onRefresh}
      />

      {/* 3-Intersection Phase and Offset Breakdown */}
      <div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
            <Sliders className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Consecutive Intersections Phase & Offset Telemetry
          </h3>
          <span className="text-xs text-slate-600 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
            Green Band Overlap: <strong className="text-emerald-600 dark:text-emerald-400">{corridorState?.progression_bandwidth_s ?? 29.2}s</strong>
          </span>
        </div>

        <SignalVisualizer
          intersections={intersections}
          signals={corridorState?.signals || []}
        />
      </div>

      {/* Active Vehicles Telemetry Table */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Active Arterial Vehicles in Platoon Progression
            </h4>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Tracking {corridorState?.vehicles.length ?? 0} active simulated vehicles
          </span>
        </div>

        <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-3">Vehicle ID</th>
                <th className="py-2.5 px-3">Class</th>
                <th className="py-2.5 px-3">Position</th>
                <th className="py-2.5 px-3">Speed</th>
                <th className="py-2.5 px-3">Lane</th>
                <th className="py-2.5 px-3">Stops</th>
                <th className="py-2.5 px-3">Wait Time</th>
                <th className="py-2.5 px-3">S1 Gateway</th>
                <th className="py-2.5 px-3">S2 Civic</th>
                <th className="py-2.5 px-3">S3 Commercial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {!corridorState?.vehicles || corridorState.vehicles.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400 font-sans">
                    No active vehicles on corridor. Start or single-step the simulation to populate arterial traffic.
                  </td>
                </tr>
              ) : (
                corridorState.vehicles.slice(0, 25).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{v.id}</td>
                    <td className="py-2.5 px-3 uppercase text-cyan-600 dark:text-cyan-400 font-semibold">{v.vehicle_class}</td>
                    <td className="py-2.5 px-3">{v.position_m.toFixed(1)}m</td>
                    <td className="py-2.5 px-3">
                      <span className={v.speed_kmh < 2 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-600 dark:text-emerald-400'}>
                        {v.speed_kmh.toFixed(1)} km/h
                      </span>
                    </td>
                    <td className="py-2.5 px-3">Lane {v.lane}</td>
                    <td className="py-2.5 px-3">
                      <span className={v.stops_count === 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                        {v.stops_count}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">{v.wait_time_s.toFixed(1)}s</td>
                    <td className="py-2.5 px-3 font-bold">
                      {v.passed_s1 ? <span className="text-emerald-600 dark:text-emerald-400">✓</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>
                    <td className="py-2.5 px-3 font-bold">
                      {v.passed_s2 ? <span className="text-emerald-600 dark:text-emerald-400">✓</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>
                    <td className="py-2.5 px-3 font-bold">
                      {v.passed_s3 ? <span className="text-emerald-600 dark:text-emerald-400">✓</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
