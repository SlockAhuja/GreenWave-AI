import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string | number | undefined | null;
  unit?: string;
  change?: string;
  isPositive?: boolean;
  icon: LucideIcon;
  subtext?: string;
  accentColor?: 'emerald' | 'amber' | 'rose' | 'cyan' | 'indigo';
  isLoading?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  unit,
  change,
  isPositive = true,
  icon: Icon,
  subtext,
  accentColor = 'emerald',
  isLoading = false
}) => {
  const accentMap = {
    emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 group-hover:border-emerald-400',
    amber: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 group-hover:border-amber-400',
    rose: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 group-hover:border-rose-400',
    cyan: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-500/10 border-cyan-200 dark:border-cyan-500/20 group-hover:border-cyan-400',
    indigo: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/20 group-hover:border-indigo-400',
  };

  const isValueAvailable = value !== undefined && value !== null && value !== '';

  return (
    <div className="group relative bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 shadow-xs dark:shadow-none">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wider uppercase">{title}</span>
        <div className={`p-2.5 rounded-lg border transition-colors ${accentMap[accentColor]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>

      <div className="flex items-baseline gap-2">
        {isLoading ? (
          <div className="h-8 w-24 bg-slate-200 dark:bg-slate-800 animate-pulse rounded" />
        ) : isValueAvailable ? (
          <>
            <span className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white font-mono">{value}</span>
            {unit && <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{unit}</span>}
          </>
        ) : (
          <span className="text-2xl font-mono text-slate-400 italic text-sm">Unavailable</span>
        )}
      </div>

      {(change || subtext) && (
        <div className="mt-3 flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {change && (
            <span className={`font-semibold ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {change}
            </span>
          )}
          {subtext && <span className="text-slate-500 dark:text-slate-400 text-[11px] truncate">{subtext}</span>}
        </div>
      )}
    </div>
  );
};
