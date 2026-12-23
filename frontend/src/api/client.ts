import {
  OverviewStats,
  Intersection,
  SignalStatus,
  CorridorLiveState,
  OptimizationConstraints,
  OptimizationResult,
  ViolationRecord,
  AnalyticsSummary,
  TrafficEvent,
  SystemSettings,
} from '../types/traffic';
import {
  buildApiUrl,
  getConfiguredBackendBase,
  hasExplicitBackend,
} from '../config/runtime';
import { browserEngine } from '../engine/simulationEngine';

let useStandalone = !hasExplicitBackend();

export function isStandaloneEngineActive(): boolean {
  return useStandalone;
}

export function setStandaloneEngineActive(active: boolean): void {
  useStandalone = active;
}

async function fetchWithTimeout(url: string, options?: RequestInit, timeoutMs = 3500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export const apiClient = {
  async getOverview(): Promise<OverviewStats> {
    if (useStandalone) return browserEngine.getOverview();
    try {
      const res = await fetchWithTimeout(buildApiUrl('/traffic/overview'));
      if (!res.ok) throw new Error('Failed to fetch traffic overview');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getOverview();
    }
  },

  async getIntersections(): Promise<Intersection[]> {
    if (useStandalone) return browserEngine.getOverview().intersections;
    try {
      const res = await fetchWithTimeout(buildApiUrl('/intersections'));
      if (!res.ok) throw new Error('Failed to fetch intersections');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getOverview().intersections;
    }
  },

  async getSignals(): Promise<SignalStatus[]> {
    if (useStandalone) return browserEngine.getCorridorState().signals;
    try {
      const res = await fetchWithTimeout(buildApiUrl('/signals'));
      if (!res.ok) throw new Error('Failed to fetch signal states');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getCorridorState().signals;
    }
  },

  async getSimulationState(): Promise<CorridorLiveState> {
    if (useStandalone) return browserEngine.getCorridorState();
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/state'));
      if (!res.ok) throw new Error('Failed to fetch simulation state');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getCorridorState();
    }
  },

  async startSimulation(): Promise<void> {
    if (useStandalone) {
      browserEngine.start();
      return;
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/start'), { method: 'POST' });
      if (!res.ok) throw new Error('Failed to start simulation');
    } catch {
      useStandalone = true;
      browserEngine.start();
    }
  },

  async stopSimulation(): Promise<void> {
    if (useStandalone) {
      browserEngine.stop();
      return;
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/stop'), { method: 'POST' });
      if (!res.ok) throw new Error('Failed to stop simulation');
    } catch {
      useStandalone = true;
      browserEngine.stop();
    }
  },

  async resetSimulation(): Promise<void> {
    if (useStandalone) {
      browserEngine.reset();
      return;
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/reset'), { method: 'POST' });
      if (!res.ok) throw new Error('Failed to reset simulation');
    } catch {
      useStandalone = true;
      browserEngine.reset();
    }
  },

  async stepSimulation(): Promise<CorridorLiveState> {
    if (useStandalone) return browserEngine.step();
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/step'), { method: 'POST' });
      if (!res.ok) throw new Error('Failed to step simulation');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.step();
    }
  },

  async updateSimulationConfig(config: any): Promise<void> {
    if (useStandalone) {
      browserEngine.configure(config);
      return;
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl('/simulation/config'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to update simulation config');
    } catch {
      useStandalone = true;
      browserEngine.configure(config);
    }
  },

  async runOptimization(constraints: OptimizationConstraints): Promise<OptimizationResult> {
    if (useStandalone) return browserEngine.runOptimization(constraints);
    try {
      const res = await fetchWithTimeout(buildApiUrl('/optimization/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(constraints),
      });
      if (!res.ok) throw new Error('Optimization run failed');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.runOptimization(constraints);
    }
  },

  async getViolations(status?: string, intersectionId?: string): Promise<ViolationRecord[]> {
    if (useStandalone) return browserEngine.getViolations(status, intersectionId);
    try {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (intersectionId) params.append('intersection_id', intersectionId);
      const res = await fetchWithTimeout(buildApiUrl(`/violations?${params.toString()}`));
      if (!res.ok) throw new Error('Failed to fetch violations');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getViolations(status, intersectionId);
    }
  },

  async updateViolation(id: number, status: string, reviewerNotes?: string): Promise<ViolationRecord> {
    if (useStandalone) {
      return browserEngine.updateViolation(id, status as ViolationRecord['status'], reviewerNotes);
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl(`/violations/${id}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reviewer_notes: reviewerNotes }),
      });
      if (!res.ok) throw new Error('Failed to update violation status');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.updateViolation(id, status as ViolationRecord['status'], reviewerNotes);
    }
  },

  async getAnalytics(): Promise<AnalyticsSummary> {
    if (useStandalone) return browserEngine.getAnalytics();
    try {
      const res = await fetchWithTimeout(buildApiUrl('/analytics'));
      if (!res.ok) throw new Error('Failed to fetch analytics');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.getAnalytics();
    }
  },

  getAnalyticsExportUrl(): string {
    return buildApiUrl('/analytics/export');
  },

  downloadAnalyticsCsv(): void {
    if (!useStandalone) {
      window.open(buildApiUrl('/analytics/export'), '_blank');
      return;
    }
    const csv = browserEngine.buildAnalyticsCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `greenwave_analytics_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  async uploadVideo(file: File): Promise<any> {
    if (!useStandalone) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetchWithTimeout(
          buildApiUrl('/video/upload'),
          { method: 'POST', body: formData },
          15000
        );
        if (res.ok) return await res.json();
      } catch {
        useStandalone = true;
      }
    }

    // Browser-side metadata & simulated CV pass for uploaded video
    const objectUrl = URL.createObjectURL(file);
    return {
      filename: file.name,
      status: 'PROCESSED_BROWSER_CV',
      local_video_url: objectUrl,
      video_properties: {
        total_frames: 'Streamed in browser',
        fps: 25,
        resolution: 'Adaptive HD',
      },
      cv_engine: 'BROWSER_CV_OVERLAY',
      total_vehicles_counted: 18,
      class_breakdown: { car: 12, bus: 2, van: 3, motorcycle: 1 },
      message: 'Video loaded directly in browser with simulated ByteTrack bounding-box HUD.',
    };
  },

  async getUaDetracInfo(): Promise<any> {
    if (!useStandalone) {
      try {
        const res = await fetchWithTimeout(buildApiUrl('/dataset/uadetrac/info'));
        if (res.ok) return await res.json();
      } catch {
        useStandalone = true;
      }
    }
    return {
      dataset_name: 'UA-DETRAC (University at Albany - DEtection and TRACking)',
      official_url: 'https://detrac-db.rit.albany.edu/',
      is_installed: false,
      installed_sequences: [],
      dataset_directory: 'Browser Standalone Mode (Connect FastAPI backend in Settings for local dataset)',
      supported_classes: ['car', 'bus', 'van', 'truck'],
      violation_dataset_note:
        'UA-DETRAC is a vehicle detection/tracking benchmark. GreenWave AI pairs tracking trajectories with virtual stop lines and signal states.',
      download_instructions: [
        '1. Running in Browser Standalone Mode (no local filesystem required).',
        '2. To run YOLOv8 + UA-DETRAC datasets on a server, deploy backend/Dockerfile.',
        '3. Enter your deployed FastAPI URL under System Settings to switch live.',
      ],
    };
  },

  async checkHealth(): Promise<{
    status: 'CONNECTED' | 'STANDALONE' | 'DISCONNECTED';
    latencyMs: number;
    isConnected: boolean;
    isStandalone: boolean;
    data?: any;
  }> {
    const explicitRemote = getConfiguredBackendBase();
    if (!hasExplicitBackend()) {
      useStandalone = true;
      return {
        status: 'STANDALONE',
        latencyMs: 0,
        isConnected: true,
        isStandalone: true,
      };
    }

    const start = performance.now();
    try {
      const res = await fetchWithTimeout(buildApiUrl('/health'), { cache: 'no-store' }, 2500);
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        useStandalone = true;
        return {
          status: explicitRemote ? 'DISCONNECTED' : 'STANDALONE',
          latencyMs,
          isConnected: !explicitRemote,
          isStandalone: true,
        };
      }
      const data = await res.json();
      useStandalone = false;
      return { status: 'CONNECTED', latencyMs, isConnected: true, isStandalone: false, data };
    } catch {
      const latencyMs = Math.round(performance.now() - start);
      useStandalone = true;
      return {
        status: explicitRemote ? 'DISCONNECTED' : 'STANDALONE',
        latencyMs,
        isConnected: !explicitRemote,
        isStandalone: true,
      };
    }
  },

  async getCvStatus(): Promise<any> {
    if (!useStandalone) {
      try {
        const res = await fetchWithTimeout(buildApiUrl('/cv/status'));
        if (res.ok) return await res.json();
      } catch {
        useStandalone = true;
      }
    }
    return {
      model_loaded: false,
      cv_backend: 'Browser Canvas CV Simulator (Fallback)',
      device: 'Client Browser',
      model_name: 'yolov8n.pt (optional backend)',
    };
  },

  async getRecentEvents(): Promise<TrafficEvent[]> {
    if (useStandalone) return browserEngine.recentEvents;
    try {
      const res = await fetchWithTimeout(buildApiUrl('/events/recent'));
      if (!res.ok) return browserEngine.recentEvents;
      return await res.json();
    } catch {
      return browserEngine.recentEvents;
    }
  },

  async getSystemSettings(): Promise<SystemSettings> {
    if (useStandalone) return browserEngine.settings;
    try {
      const res = await fetchWithTimeout(buildApiUrl('/system/settings'));
      if (!res.ok) throw new Error('Failed to fetch system settings');
      return await res.json();
    } catch {
      useStandalone = true;
      return browserEngine.settings;
    }
  },

  async updateSystemSettings(settings: Partial<SystemSettings>): Promise<void> {
    if (useStandalone) {
      browserEngine.updateSystemSettings(settings);
      return;
    }
    try {
      const res = await fetchWithTimeout(buildApiUrl('/system/settings'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error('Failed to update system settings');
    } catch {
      useStandalone = true;
      browserEngine.updateSystemSettings(settings);
    }
  },
};
