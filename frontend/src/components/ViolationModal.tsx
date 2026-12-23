import React, { useEffect, useState } from 'react';
import { ViolationRecord } from '../types/traffic';
import { X, CheckCircle, XCircle, AlertTriangle, Shield } from 'lucide-react';
import { buildApiUrl } from '../config/runtime';

interface ViolationModalProps {
  violation: ViolationRecord | null;
  onClose: () => void;
  onUpdateStatus: (id: number, status: string, notes: string) => Promise<void>;
}

export const ViolationModal: React.FC<ViolationModalProps> = ({
  violation,
  onClose,
  onUpdateStatus
}) => {
  const [notes, setNotes] = useState<string>(violation?.reviewer_notes || '');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    setNotes(violation?.reviewer_notes || '');
  }, [violation]);

  if (!violation) return null;

  const evidenceSrc = violation.evidence_image_path
    ? violation.evidence_image_path.startsWith('http')
      ? violation.evidence_image_path
      : buildApiUrl(violation.evidence_image_path)
    : null;

  const handleAction = async (status: string) => {
    setSubmitting(true);
    try {
      await onUpdateStatus(violation.id, status, notes);
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative text-slate-900 dark:text-white transition-colors">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white m-0">
              Potential Stop-Line Transgression Review
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              Event Ref #{violation.id} • Timestamp: {new Date(violation.timestamp).toLocaleString()} • Human-in-the-Loop Workflow
            </p>
          </div>
        </div>

        {/* Evidence Image / Snapshot Preview */}
        <div className="mb-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 aspect-video flex items-center justify-center relative">
          {evidenceSrc ? (
            <img
              src={evidenceSrc}
              alt="Visual Evidence Frame"
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : null}
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <div className="px-3 py-1.5 rounded-md bg-rose-950/80 border border-rose-800 text-rose-300 text-xs font-mono mb-2">
              STOP LINE CROSSING EVIDENCE FRAME
            </div>
            <p className="text-xs text-slate-300 max-w-md">
              Correlated with Intersection <span className="text-white font-mono font-bold">{violation.intersection_id}</span> during <span className="text-rose-400 font-bold">RED PHASE</span>.
            </p>
          </div>
        </div>

        {/* Evidence Telemetry Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-5">
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Intersection:</span>
            <span className="text-slate-900 dark:text-white font-mono font-bold text-sm">{violation.intersection_id}</span>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Vehicle Class:</span>
            <span className="text-cyan-600 dark:text-cyan-400 font-mono font-bold text-sm uppercase">{violation.vehicle_class}</span>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] block">Approach Speed:</span>
            <span className="text-slate-900 dark:text-white font-mono font-bold text-sm">{violation.speed_kmh} km/h</span>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] block">CV Confidence:</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold text-sm">{(violation.confidence * 100).toFixed(0)}%</span>
          </div>
        </div>

        {/* Ethics & Legal Statement */}
        <div className="mb-5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
          <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-slate-800 dark:text-slate-200">Ethical & Privacy Notice:</strong> This platform automatically flags potential events for human verification. It does not identify vehicle owners, read private identity data, or make automated guilt declarations.
          </span>
        </div>

        {/* Reviewer Notes Input */}
        <div className="mb-6">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
            Reviewer Determination Notes:
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add reasoning for confirmation or dismissal (e.g., cleared on amber, emergency vehicle, dilemma zone)..."
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Decision Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => handleAction('DISMISSED')}
            disabled={submitting}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <XCircle className="w-4 h-4 text-slate-500" />
            Dismiss (Dilemma Zone / False Trigger)
          </button>
          <button
            onClick={() => handleAction('CONFIRMED_VIOLATION')}
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-md glow-red transition-all"
          >
            <CheckCircle className="w-4 h-4" />
            Confirm Stop-Line Violation
          </button>
        </div>
      </div>
    </div>
  );
};
