import React, { useState } from 'react';
import {
  Menu,
  Sun,
  Moon,
  RefreshCw,
  Play,
  Pause,
  Radio,
  Wifi,
  WifiOff,
  Layers,
  Camera
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useCamera } from '../context/CameraContext';

interface HeaderProps {
  activeTab: string;
  isSidebarCollapsed: boolean;
  onToggleMobileMenu: () => void;
  backendStatus: { status: string; latencyMs: number };
  simulationRunning: boolean;
  dataSourceMode: string;
  controllerType: string;
  onRefresh: () => Promise<void>;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  isSidebarCollapsed,
  onToggleMobileMenu,
  backendStatus,
  simulationRunning,
  dataSourceMode,
  controllerType,
  onRefresh
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { cameraStateLabel, detectionStateLabel, metrics: camMetrics, selectedCamera } = useCamera();
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const pageMeta: Record<string, { title: string; subtitle: string }> = {
    overview: {
      title: 'Arterial Corridor Overview',
      subtitle: 'Real-time telemetry, queue dissipation, and three-intersection progression status'
    },
    'hardware-prototype': {
      title: 'Hardware Prototype & USB Webcam',
      subtitle: 'Camera authorization, external USB webcam selection, NodeMCU Wi-Fi, and Arduino Uno LED control'
    },
    'live-monitoring': {
      title: 'Live Computer Vision Monitoring',
      subtitle: 'YOLOv8 vehicle detection, ByteTrack tracking, class tally, and UA-DETRAC benchmark ingestion'
    },
    coordination: {
      title: 'Signal Coordination & Wave Simulation',
      subtitle: 'Consecutive arterial signals (S1 ➔ S2 ➔ S3) with green progression wave band controls'
    },
    'ai-prediction': {
      title: 'AI Prediction & Timing Optimization',
      subtitle: 'Kinematic travel-time progression, Webster split optimization, and safety constraint auditing'
    },
    violations: {
      title: 'Stop-Bar Violation Verification',
      subtitle: 'Correlated red-phase stop-line transgression monitoring with human-in-the-loop review'
    },
    analytics: {
      title: 'Performance Analytics & Benchmark Reports',
      subtitle: 'Comparative metrics between fixed-time baseline and coordinated GreenWave AI with CSV export'
    },
    settings: {
      title: 'System Settings & Geometry Configuration',
      subtitle: 'Corridor link distances, progression design speeds, safety thresholds, and CV model status'
    }
  };

  const meta = pageMeta[activeTab] || {
    title: 'GreenWave AI Command Center',
    subtitle: 'Predictive Traffic Signal Coordination System'
  };

  const handleRefreshClick = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  return (
    <header
      className={`sticky top-0 z-20 h-16 border-b transition-colors duration-200 flex items-center justify-between px-4 lg:px-8 ${
        isDark
          ? 'bg-[#090d16]/95 border-slate-800 text-slate-100 backdrop-blur-md'
          : 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-md shadow-2xs'
      }`}
    >
      {/* Left: Mobile Menu Toggle & Title */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="md:hidden p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div>
          <h1 className="text-base lg:text-lg font-bold tracking-tight m-0 text-slate-900 dark:text-white leading-tight">
            {meta.title}
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 m-0 truncate max-w-md lg:max-w-xl">
            {meta.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Operational Status Badges & Controls */}
      <div className="flex items-center gap-2 lg:gap-3 text-xs">
        {/* Shared Camera Status Pill across all modules */}
        <div
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium ${
            cameraStateLabel === 'Camera Connected'
              ? isDark
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/80'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : cameraStateLabel === 'Permission Required'
              ? isDark
                ? 'bg-amber-950/40 text-amber-400 border-amber-800/80'
                : 'bg-amber-50 text-amber-700 border-amber-200'
              : isDark
              ? 'bg-rose-950/40 text-rose-400 border-rose-800/80'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
          title={`${cameraStateLabel} • ${detectionStateLabel} • ${camMetrics.selected_camera_name || selectedCamera?.name || 'No camera'}`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span className="truncate max-w-[140px]">
            {camMetrics.camera_connected
              ? `${camMetrics.selected_camera_name || selectedCamera?.name || 'USB Cam'} (${camMetrics.vehicle_detection_count})`
              : cameraStateLabel}
          </span>
        </div>
        {/* Backend Verification Pill */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium ${
            backendStatus.status === 'CONNECTED'
              ? isDark
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/80'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : backendStatus.status === 'STANDALONE'
              ? isDark
                ? 'bg-cyan-950/40 text-cyan-400 border-cyan-800/80'
                : 'bg-cyan-50 text-cyan-700 border-cyan-200'
              : isDark
              ? 'bg-rose-950/40 text-rose-400 border-rose-800/80'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
          title={
            backendStatus.status === 'CONNECTED'
              ? `API Gateway Connected (${backendStatus.latencyMs}ms)`
              : backendStatus.status === 'STANDALONE'
              ? 'Running 100% client-side in Browser Standalone Mode'
              : 'Backend Gateway Disconnected'
          }
        >
          {backendStatus.status === 'CONNECTED' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Backend: {backendStatus.latencyMs}ms</span>
            </>
          ) : backendStatus.status === 'STANDALONE' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
              <span>Browser Engine</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-rose-500" />
              <span>Fallback Mode</span>
            </>
          )}
        </div>

        {/* Simulation State Pill */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-medium ${
            simulationRunning
              ? isDark
                ? 'bg-emerald-950/30 text-emerald-400 border-emerald-800'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : isDark
              ? 'bg-amber-950/30 text-amber-400 border-amber-800'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {simulationRunning ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>SIM RUNNING</span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>SIM PAUSED</span>
            </>
          )}
        </div>

        {/* Controller Type Tag */}
        <div
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold ${
            controllerType === 'COORDINATED_GREENWAVE'
              ? isDark
                ? 'bg-cyan-950/40 text-cyan-400 border-cyan-800'
                : 'bg-cyan-50 text-cyan-800 border-cyan-200'
              : isDark
              ? 'bg-slate-900 text-slate-300 border-slate-800'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          <span>{controllerType === 'COORDINATED_GREENWAVE' ? 'GREENWAVE AI' : 'FIXED BASELINE'}</span>
        </div>

        {/* Manual Refresh Button */}
        <button
          onClick={handleRefreshClick}
          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
          }`}
          aria-label="Refresh dashboard data"
          title="Refresh data"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-500' : ''}`} />
        </button>

        {/* Theme Switcher Toggle */}
        <button
          onClick={toggleTheme}
          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900 hover:bg-slate-800 text-amber-400 border-slate-800'
              : 'bg-slate-100 hover:bg-slate-200 text-indigo-600 border-slate-200'
          }`}
          aria-label={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
          title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
