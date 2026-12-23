import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Download,
  TrendingDown,
  Fuel,
  Leaf,
  Timer,
  CheckCircle,
  FileSpreadsheet,
  Layers,
  Info,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell
} from 'recharts';
import { AnalyticsSummary } from '../types/traffic';
import { apiClient } from '../api/client';
import { useTheme } from '../context/ThemeContext';

export const AnalyticsPage: React.FC = () => {
  const { isDark } = useTheme();
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    apiClient.getAnalytics()
      .then((res) => {
        if (mounted) setData(res);
      })
      .catch(console.error)
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleExportCsv = () => {
    apiClient.downloadAnalyticsCsv();
  };

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const textStroke = isDark ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0b1120' : '#ffffff',
    borderColor: isDark ? '#1e293b' : '#e2e8f0',
    color: isDark ? '#f8fafc' : '#0f172a',
    borderRadius: '8px',
    fontSize: '12px',
    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
  };

  if (loading || !data) {
    return (
      <div className="py-24 text-center text-slate-500 font-mono text-xs flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        <span>Loading GreenWave Analytics & Comparative Metrics...</span>
      </div>
    );
  }

  const { comparison, hourly_trends, intersection_stats, stops_distribution } = data;

  const stopsData = [
    { name: '0 Stops (Green Wave)', GreenWave: stops_distribution.greenwave.zero_stops_percent, Baseline: stops_distribution.baseline_fixed.zero_stops_percent },
    { name: '1 Stop', GreenWave: stops_distribution.greenwave.one_stop_percent, Baseline: stops_distribution.baseline_fixed.one_stop_percent },
    { name: '2+ Stops', GreenWave: stops_distribution.greenwave.two_plus_stops_percent, Baseline: stops_distribution.baseline_fixed.two_plus_stops_percent },
  ];

  return (
    <div className="space-y-6">
      {/* Header with Export CTA */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
              <BarChart3 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Corridor Performance Analytics & Baseline Benchmark
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              SIMULATED TELEMETRY
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-1">
            Empirical comparison: Isolated Fixed-Time Controller vs Dynamic Predictive GreenWave Coordination.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shadow-md glow-green"
          title="Download detailed corridor metrics CSV"
        >
          <Download className="w-4 h-4" />
          Export Corridor CSV Report
        </button>
      </div>

      {/* High-Level Impact Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-2">
            <span>Travel Time Reduction</span>
            <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-2xl lg:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            -{comparison.improvements.travel_time_reduction_percent}%
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
            128.4s ➔ 79.6s across 3 consecutive signals
          </span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-2">
            <span>Intersection Delay Reduction</span>
            <Timer className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-2xl lg:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            -{comparison.improvements.waiting_time_reduction_percent}%
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
            54.2s ➔ 18.3s queue idling delay
          </span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-2">
            <span>Vehicle Stops Avoided</span>
            <CheckCircle className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <span className="text-2xl lg:text-3xl font-bold font-mono text-cyan-600 dark:text-cyan-400">
            -{comparison.improvements.stops_reduction_percent}%
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
            2.14 ➔ 0.42 stops / corridor transit
          </span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs mb-2">
            <span>Fuel & Emissions Factor</span>
            <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="text-2xl lg:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            -{comparison.improvements.fuel_emissions_reduction_percent}%
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
            Mitigated deceleration & idle fuel burn
          </span>
        </div>
      </div>

      {/* Chart 1: Hourly Travel Time Comparison (Baseline vs GreenWave) */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Corridor Travel Time Profile across Hours (Seconds)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
              Comparison between Fixed-Time Baseline and Proposed GreenWave AI during Peak & Off-Peak Traffic.
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
            Peak Delay Mitigated
          </span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={hourly_trends} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="hour" stroke={textStroke} fontSize={11} />
              <YAxis stroke={textStroke} fontSize={11} domain={[60, 170]} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
              <Line
                type="monotone"
                dataKey="baseline_travel_time"
                name="Baseline Fixed-Time (s)"
                stroke="#f59e0b"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="greenwave_travel_time"
                name="Proposed GreenWave AI (s)"
                stroke="#10b981"
                strokeWidth={3}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2 & Chart 3 Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stops Distribution (% 0 stops vs 1 stop vs 2+ stops) */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Stops per Vehicle Trip Distribution (%)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
              Empirical probability of a straight-travelling vehicle clearing all 3 signals without stopping.
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stopsData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" stroke={textStroke} fontSize={11} />
                <YAxis stroke={textStroke} fontSize={11} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Bar dataKey="Baseline" name="Fixed-Time Baseline (%)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="GreenWave" name="GreenWave AI (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Intersection Delays and Queue Stats */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Intersection Average Queue & Compliance Metrics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
              Queue length and stop-line compliance breakdown by corridor intersection.
            </p>
          </div>

          <div className="space-y-3 font-mono text-xs">
            {intersection_stats.map((stat) => (
              <div key={stat.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex justify-between font-sans font-bold text-slate-900 dark:text-white text-sm">
                  <span>{stat.name}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono text-xs font-semibold">
                    {stat.compliance_rate_percent}% compliance
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">AVG QUEUE</span>
                    <span className="text-slate-900 dark:text-white font-bold">{stat.avg_queue} veh</span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">MAX QUEUE</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold">{stat.max_queue} veh</span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">AVG DELAY</span>
                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{stat.avg_delay_s}s</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
