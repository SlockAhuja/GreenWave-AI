import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Filter,
  Shield,
  Search,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { ViolationRecord } from '../types/traffic';
import { apiClient } from '../api/client';
import { ViolationModal } from '../components/ViolationModal';

export const ViolationMonitoringPage: React.FC = () => {
  const [violations, setViolations] = useState<ViolationRecord[]>([]);
  const [selectedViolation, setSelectedViolation] = useState<ViolationRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  const fetchViolations = async () => {
    setLoading(true);
    try {
      const filter = statusFilter === 'ALL' ? undefined : statusFilter;
      const data = await apiClient.getViolations(filter);
      setViolations(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchViolations();
  }, [statusFilter]);

  const handleUpdateStatus = async (id: number, status: string, notes: string) => {
    await apiClient.updateViolation(id, status, notes);
    await fetchViolations();
  };

  const filteredViolations = violations.filter((v) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      v.id.toString().includes(query) ||
      v.intersection_id.toLowerCase().includes(query) ||
      v.vehicle_class.toLowerCase().includes(query) ||
      v.status.toLowerCase().includes(query)
    );
  });

  const pendingCount = violations.filter((v) => v.status === 'PENDING_REVIEW').length;
  const confirmedCount = violations.filter((v) => v.status === 'CONFIRMED_VIOLATION').length;
  const dismissedCount = violations.filter((v) => v.status === 'DISMISSED').length;

  return (
    <div className="space-y-6">
      {/* Ethical Protocol Notice */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white m-0">
                Red-Light & Stop-Line Violation Verification Portal
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 font-semibold">
                HUMAN-IN-THE-LOOP ADJUDICATION
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 mb-0 leading-relaxed">
              In strict adherence to ethical intelligent transportation guidelines, this system records candidate crossing events requiring correlated signal state, calibrated stop line, and tracking evidence. No vehicle owner is identified, and no automated guilt declaration is made.
            </p>
          </div>
        </div>
      </div>

      {/* Tally Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm transition-colors">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono uppercase block">Total Logged Triggers</span>
          <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{violations.length}</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">Multi-signal corridors</span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm transition-colors">
          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-mono uppercase block">Pending Operator Review</span>
          <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-300">{pendingCount}</span>
          <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 block mt-1">Awaiting determination</span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm transition-colors">
          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-mono uppercase block">Confirmed Violations</span>
          <span className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">{confirmedCount}</span>
          <span className="text-[10px] text-rose-600/80 dark:text-rose-400/80 block mt-1">Validated by human review</span>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm transition-colors">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono uppercase block">Dismissed / Dilemma Zone</span>
          <span className="text-2xl font-bold font-mono text-slate-700 dark:text-slate-300">{dismissedCount}</span>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block mt-1">False positives filtered</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-sm transition-colors">
        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
          {['ALL', 'PENDING_REVIEW', 'CONFIRMED_VIOLATION', 'DISMISSED'].map((filter) => (
            <button
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                statusFilter === filter
                  ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {filter.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        {/* Search Input & Refresh */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by ID, class, signal..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            onClick={fetchViolations}
            className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 cursor-pointer"
            title="Refresh records"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Violations Table */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-[10px] uppercase">
              <tr>
                <th className="py-3 px-4">Event Ref</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Intersection</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Speed</th>
                <th className="py-3 px-4">Stop Line Dist</th>
                <th className="py-3 px-4">Confidence</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {filteredViolations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 font-sans">
                    {loading ? 'Fetching violation records...' : 'No candidate violation events matching the current criteria.'}
                  </td>
                </tr>
              ) : (
                filteredViolations.map((v) => {
                  const isPending = v.status === 'PENDING_REVIEW';
                  const isConfirmed = v.status === 'CONFIRMED_VIOLATION';
                  const isDismissed = v.status === 'DISMISSED';

                  return (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">#{v.id}</td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                        {new Date(v.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">{v.intersection_id}</td>
                      <td className="py-3 px-4 uppercase text-cyan-600 dark:text-cyan-400 font-bold">{v.vehicle_class}</td>
                      <td className="py-3 px-4 font-medium">{v.speed_kmh.toFixed(1)} km/h</td>
                      <td className="py-3 px-4">{v.stop_line_distance_m.toFixed(1)}m past</td>
                      <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-semibold">
                        {(v.confidence * 100).toFixed(0)}%
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isPending
                              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                              : isConfirmed
                              ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isPending && <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                          {isConfirmed && <CheckCircle2 className="w-3 h-3 text-rose-600 dark:text-rose-400" />}
                          {isDismissed && <XCircle className="w-3 h-3 text-slate-500" />}
                          {v.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedViolation(v)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" /> Review Frame
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal Dialog */}
      <ViolationModal
        violation={selectedViolation}
        onClose={() => setSelectedViolation(null)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
};
