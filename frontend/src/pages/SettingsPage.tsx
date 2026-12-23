import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Moon,
  Sun,
  Sliders,
  ShieldCheck,
  Database,
  Activity,
  Cpu,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Server,
  Layers,
  MapPin
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { apiClient, isStandaloneEngineActive } from '../api/client';
import { getSavedBackendUrl, setSavedBackendUrl } from '../config/runtime';
import { SystemSettings } from '../types/traffic';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme, isDark } = useTheme();
  const [remoteBackendUrl, setRemoteBackendUrl] = useState<string>(() => getSavedBackendUrl());

  const [settings, setSettings] = useState<SystemSettings>({
    cycle_length_s: 80.0,
    speed_limit_kmh: 40.0,
    distance_s1_s2_m: 400.0,
    distance_s2_s3_m: 450.0,
    min_green_s: 10.0,
    max_green_s: 65.0,
    yellow_change_s: 3.5,
    all_red_s: 2.0,
    min_pedestrian_clearance_s: 15.0,
    default_controller: 'COORDINATED_GREENWAVE',
    simulation_speed_factor: 1.0,
    yolo_model_name: 'yolov8n.pt',
    is_yolo_loaded: false,
    dataset_directory: 'backend/data/uadetrac',
    is_dataset_installed: false
  });

  const [backendHealth, setBackendHealth] = useState<{ isConnected: boolean; latencyMs: number } | null>(null);
  const [cvStatus, setCvStatus] = useState<any>(null);
  const [uadetracInfo, setUadetracInfo] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    Promise.all([
      apiClient.getSystemSettings().catch(() => null),
      apiClient.checkHealth().catch(() => ({ isConnected: false, latencyMs: 0, status: 'DISCONNECTED' })),
      apiClient.getCvStatus().catch(() => null),
      apiClient.getUaDetracInfo().catch(() => null)
    ]).then(([sysSettings, health, cv, uadetrac]) => {
      if (mounted) {
        if (sysSettings) {
          setSettings(sysSettings);
        }
        setBackendHealth(health);
        setCvStatus(cv);
        setUadetracInfo(uadetrac);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);

    // Validate numerical boundaries
    if (settings.distance_s1_s2_m < 100 || settings.distance_s1_s2_m > 2000) {
      setErrorMessage('S1-S2 distance must be between 100m and 2000m.');
      setSaving(false);
      return;
    }
    if (settings.distance_s2_s3_m < 100 || settings.distance_s2_s3_m > 2000) {
      setErrorMessage('S2-S3 distance must be between 100m and 2000m.');
      setSaving(false);
      return;
    }
    if (settings.speed_limit_kmh < 15 || settings.speed_limit_kmh > 80) {
      setErrorMessage('Progression speed limit must be between 15 km/h and 80 km/h.');
      setSaving(false);
      return;
    }
    if (settings.min_green_s < 5 || settings.min_green_s > 30) {
      setErrorMessage('Minimum green interval must be between 5s and 30s.');
      setSaving(false);
      return;
    }
    if (settings.max_green_s < settings.min_green_s + 10) {
      setErrorMessage('Maximum green must be at least 10s greater than minimum green.');
      setSaving(false);
      return;
    }

    try {
      setSavedBackendUrl(remoteBackendUrl);
      await apiClient.updateSystemSettings(settings);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Failed to persist settings to backend');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSettings({
      cycle_length_s: 80.0,
      speed_limit_kmh: 40.0,
      distance_s1_s2_m: 400.0,
      distance_s2_s3_m: 450.0,
      min_green_s: 10.0,
      max_green_s: 65.0,
      yellow_change_s: 3.5,
      all_red_s: 2.0,
      min_pedestrian_clearance_s: 15.0,
      default_controller: 'COORDINATED_GREENWAVE',
      simulation_speed_factor: 1.0,
      yolo_model_name: 'yolov8n.pt',
      is_yolo_loaded: false,
      dataset_directory: 'backend/data/uadetrac',
      is_dataset_installed: false
    });
    setErrorMessage(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white m-0">
              System Settings & Corridor Parameters
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
              Configure command-centre appearance, corridor geometry, kinematic thresholds, and verify backend subsystem status.
            </p>
          </div>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold">
            {isStandaloneEngineActive()
              ? 'System settings applied and persisted in browser storage!'
              : 'System settings applied to live FastAPI corridor engine!'}
          </span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Appearance Settings */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <Moon className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Visual Theme & Appearance
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                isDark
                  ? 'border-emerald-500 bg-slate-900 text-white ring-2 ring-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 hover:bg-slate-200/70 text-slate-700'
              }`}
            >
              <div className="p-2 rounded-lg bg-slate-800 text-cyan-400">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-xs block">Dark Mode (Command Centre)</span>
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Deep navy canvas, neon green accents, optimal for continuous traffic monitoring operations.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                !isDark
                  ? 'border-emerald-500 bg-white text-slate-900 ring-2 ring-emerald-500/20 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
              }`}
            >
              <div className="p-2 rounded-lg bg-amber-100 text-amber-600">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-xs block">Light Mode (Research Standard)</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                  High contrast neutral canvas `#f8fafc` with crisp borders and clean typography.
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Simulation Defaults */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <Sliders className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Simulation Engine Defaults & Active Controller
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Default Signal Controller Mode:
              </label>
              <select
                value={settings.default_controller}
                onChange={(e) => setSettings({ ...settings, default_controller: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-medium"
              >
                <option value="COORDINATED_GREENWAVE">COORDINATED_GREENWAVE (Dynamic Platoon Offsets)</option>
                <option value="FIXED_TIME">FIXED_TIME (Isolated 0s Static Baseline)</option>
              </select>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                Primary control algorithm active when simulation starts
              </span>
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Default Simulation Speed Factor:
              </label>
              <select
                value={settings.simulation_speed_factor}
                onChange={(e) => setSettings({ ...settings, simulation_speed_factor: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-medium"
              >
                <option value={0.5}>0.5x (Slow Motion Precision)</option>
                <option value={1.0}>1.0x (Real-Time Physics)</option>
                <option value={2.0}>2.0x (Accelerated Evaluation)</option>
                <option value={4.0}>4.0x (Fast Platoon Ingestion)</option>
              </select>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                Multiplication factor applied to integration time step
              </span>
            </div>
          </div>
        </div>

        {/* Corridor Geometry & Target Speed */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Corridor Physical Geometry & Progression Dynamics
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                S1 ➔ S2 Distance (m):
              </label>
              <input
                type="number"
                min="100"
                max="2000"
                step="25"
                value={settings.distance_s1_s2_m}
                onChange={(e) => setSettings({ ...settings, distance_s1_s2_m: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                West Gateway to Civic Center link length
              </span>
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                S2 ➔ S3 Distance (m):
              </label>
              <input
                type="number"
                min="100"
                max="2000"
                step="25"
                value={settings.distance_s2_s3_m}
                onChange={(e) => setSettings({ ...settings, distance_s2_s3_m: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                Civic Center to East Commercial link length
              </span>
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Corridor Speed Limit (km/h):
              </label>
              <input
                type="number"
                min="15"
                max="80"
                step="5"
                value={settings.speed_limit_kmh}
                onChange={(e) => setSettings({ ...settings, speed_limit_kmh: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono font-bold text-cyan-600 dark:text-cyan-400"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
                Design green-band platoon transit speed
              </span>
            </div>
          </div>
        </div>

        {/* Safety & Kinematic Controls */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Safety Clearance & Timing Bounds (MUTCD / ITE Standards)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Min Green (s):
              </label>
              <input
                type="number"
                min="5"
                max="30"
                value={settings.min_green_s}
                onChange={(e) => setSettings({ ...settings, min_green_s: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Max Green (s):
              </label>
              <input
                type="number"
                min="30"
                max="90"
                value={settings.max_green_s}
                onChange={(e) => setSettings({ ...settings, max_green_s: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Yellow Change (s):
              </label>
              <input
                type="number"
                min="3.0"
                max="6.0"
                step="0.5"
                value={settings.yellow_change_s}
                onChange={(e) => setSettings({ ...settings, yellow_change_s: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                All-Red Clear (s):
              </label>
              <input
                type="number"
                min="1.0"
                max="4.0"
                step="0.5"
                value={settings.all_red_s}
                onChange={(e) => setSettings({ ...settings, all_red_s: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Pedestrian Clear (s):
              </label>
              <input
                type="number"
                min="10"
                max="30"
                value={settings.min_pedestrian_clearance_s}
                onChange={(e) => setSettings({ ...settings, min_pedestrian_clearance_s: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>
        </div>

        {/* Subsystem & Hardware Status */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <Server className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Live Subsystem & Dataset Status
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
            {/* Backend FastAPI */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-slate-500 dark:text-slate-400 font-sans font-medium block">Execution Engine</span>
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${backendHealth?.isConnected ? 'bg-emerald-500' : 'bg-cyan-500'}`} />
                <span className="font-bold text-slate-900 dark:text-white">
                  {isStandaloneEngineActive()
                    ? 'BROWSER STANDALONE'
                    : backendHealth?.isConnected
                    ? `FASTAPI (${backendHealth.latencyMs}ms)`
                    : 'OFFLINE'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 block font-sans">
                {isStandaloneEngineActive() ? 'Client-side IDM & Optimizer' : 'Remote/Local FastAPI Server'}
              </span>
            </div>

            {/* SQLite / Browser Database */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-slate-500 dark:text-slate-400 font-sans font-medium block">Corridor Storage</span>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="font-bold text-emerald-600 dark:text-emerald-400">ACTIVE & SYNCED</span>
              </div>
              <span className="text-[10px] text-slate-400 block font-sans truncate">
                {isStandaloneEngineActive() ? 'Browser localStorage' : 'backend/data/greenwave.db'}
              </span>
            </div>

            {/* Computer Vision */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-slate-500 dark:text-slate-400 font-sans font-medium block">Computer Vision</span>
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${cvStatus?.model_loaded ? 'bg-emerald-500' : 'bg-cyan-500'}`} />
                <span className="font-bold text-slate-900 dark:text-white truncate">
                  {cvStatus?.model_loaded ? 'YOLOv8n (Loaded)' : 'SIMULATION CV'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 block font-sans">{cvStatus?.device || 'Browser / CPU'}</span>
            </div>

            {/* UA-DETRAC Dataset */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-slate-500 dark:text-slate-400 font-sans font-medium block">UA-DETRAC Benchmark</span>
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${uadetracInfo?.is_installed ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                <span className="font-bold text-slate-900 dark:text-white truncate">
                  {uadetracInfo?.is_installed ? 'DATASET FOUND' : 'SYNTHETIC FALLBACK'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 block font-sans truncate">datasets/UA-DETRAC</span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="text-xs text-slate-700 dark:text-slate-300 font-medium block mb-1">
              Optional Remote FastAPI Backend URL (for cloud YOLOv8 & SQLite):
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                placeholder="Leave blank for 100% standalone Netlify mode, or enter https://your-api.onrender.com"
                value={remoteBackendUrl}
                onChange={(e) => setRemoteBackendUrl(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-mono"
              />
              {remoteBackendUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setRemoteBackendUrl('');
                    setSavedBackendUrl('');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Clear URL
                </button>
              )}
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">
              Save settings and reload page to connect to a remote FastAPI backend, or leave empty to run everywhere on Netlify alone.
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-3">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Defaults
          </button>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md glow-green disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving System Parameters...' : 'Save & Apply System Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
