import React from 'react';
import type { Intersection, SignalStatus } from '../types/traffic';

interface SignalVisualizerProps {
  intersections: Intersection[];
  signals: SignalStatus[];
}

export const SignalVisualizer: React.FC<SignalVisualizerProps> = ({
  intersections,
  signals
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {intersections.map((inter) => {
        const sig = signals.find((s) => s.intersection_id === inter.id) || {
          phase: inter.current_phase,
          time_remaining: inter.phase_time_remaining,
          offset_s: inter.offset_s,
          green_duration: inter.green_duration,
          yellow_duration: inter.yellow_duration,
          all_red_duration: inter.all_red_duration,
          cycle_length: inter.cycle_length
        };

        const isGreen = sig.phase === 'GREEN';
        const isYellow = sig.phase === 'YELLOW';
        const isRed = sig.phase === 'RED';

        return (
          <div
            key={inter.id}
            className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs dark:shadow-md relative overflow-hidden"
          >
            {/* Top phase accent line */}
            <div
              className={`absolute top-0 left-0 right-0 h-1.5 ${
                isGreen ? 'bg-emerald-500' : isYellow ? 'bg-amber-500' : 'bg-rose-500'
              }`}
            />

            {/* Header: Name and Sequence */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-[10px] font-mono tracking-wider text-slate-500 dark:text-slate-400 uppercase">
                  Node #{inter.sequence_order} • {inter.id}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">{inter.name}</h3>
              </div>

              {/* Mini Signal Lamp Graphic */}
              <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    isRed ? 'bg-rose-500 glow-red' : 'bg-rose-950/30 dark:bg-rose-950/60'
                  }`}
                />
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    isYellow ? 'bg-amber-500 glow-yellow' : 'bg-amber-950/30 dark:bg-amber-950/60'
                  }`}
                />
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    isGreen ? 'bg-emerald-500 glow-green' : 'bg-emerald-950/30 dark:bg-emerald-950/60'
                  }`}
                />
              </div>
            </div>

            {/* Current Phase & Time Remaining Display */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/80 rounded-xl mb-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Active Phase</span>
                <span
                  className={`text-lg font-bold font-mono ${
                    isGreen ? 'text-emerald-600 dark:text-emerald-400' : isYellow ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {sig.phase}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block">Remaining</span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                  {sig.time_remaining.toFixed(1)}s
                </span>
              </div>
            </div>

            {/* Signal Details Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs mb-4">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/60">
                <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Offset:</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-mono font-semibold">{sig.offset_s.toFixed(1)}s</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/60">
                <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Green Window:</span>
                <span className="text-slate-900 dark:text-white font-mono font-semibold">{sig.green_duration.toFixed(1)}s / {sig.cycle_length}s</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/60">
                <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Queue (Main):</span>
                <span className="text-amber-600 dark:text-amber-400 font-mono font-semibold">{inter.queue_length} vehicles</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/60">
                <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Cross Queue:</span>
                <span className="text-slate-700 dark:text-slate-300 font-mono font-semibold">{inter.cross_street_queue} vehicles</span>
              </div>
            </div>

            {/* Queue Bar */}
            <div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                <span>Queue Saturation</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{Math.min(100, inter.queue_length * 10)}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    inter.queue_length > 6 ? 'bg-rose-500' : (inter.queue_length > 3 ? 'bg-amber-500' : 'bg-emerald-500')
                  }`}
                  style={{ width: `${Math.min(100, inter.queue_length * 12)}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
