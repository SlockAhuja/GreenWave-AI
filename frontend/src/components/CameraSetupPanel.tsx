import React, { useState } from 'react';
import {
  Camera,
  ShieldCheck,
  ShieldAlert,
  Play,
  Square,
  RefreshCw,
  CheckCircle2,
  Usb,
  Monitor,
  Laptop,
  AlertTriangle,
} from 'lucide-react';
import { useCamera, CameraDeviceInfo } from '../context/CameraContext';
import { buildApiUrl } from '../config/runtime';

export const CameraSetupPanel: React.FC = () => {
  const {
    permissionStatus,
    permissionError,
    devices,
    selectedCamera,
    previewIndex,
    setPreviewIndex,
    metrics,
    cameraStateLabel,
    detectionStateLabel,
    requestCameraPermission,
    refreshDevices,
    selectCamera,
    startMonitoring,
    stopMonitoring,
  } = useCamera();

  const [confirming, setConfirming] = useState(false);

  const handleUseCamera = async (dev: CameraDeviceInfo) => {
    setConfirming(true);
    await selectCamera(dev);
    setConfirming(false);
  };

  const activeDevice =
    devices.find((d) => d.index === metrics.active_index) || selectedCamera || null;
  const deviceType = metrics.selected_device_type || activeDevice?.device_type || 'NONE';

  const typeBadge =
    deviceType === 'EXTERNAL_USB'
      ? { label: 'EXTERNAL USB', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', Icon: Usb }
      : deviceType === 'VIRTUAL'
      ? { label: 'VIRTUAL', cls: 'bg-slate-500/15 text-slate-300 border-slate-600', Icon: Monitor }
      : deviceType === 'INTEGRATED'
      ? { label: 'INTEGRATED', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30', Icon: Laptop }
      : { label: 'UNSELECTED', cls: 'bg-slate-800 text-slate-400 border-slate-700', Icon: Camera };

  const statusBadgeColor =
    cameraStateLabel === 'Camera Connected'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : cameraStateLabel === 'Permission Required'
      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
      : 'bg-rose-500/15 text-rose-400 border-rose-500/30';

  const detectionBadgeColor =
    detectionStateLabel === 'Detection Running'
      ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
      : 'bg-slate-800 text-slate-400 border-slate-700';

  const counts = metrics.class_counts || { car: 0, motorcycle: 0, bus: 0, truck: 0 };

  return (
    <div className="bg-[#0f172a] border border-slate-800 rounded-lg p-4 flex flex-col gap-3 h-full">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-cyan-400 shrink-0" />
            <h2 className="text-sm font-semibold text-white m-0 truncate">
              {metrics.selected_camera_name || activeDevice?.name || 'External USB Webcam Feed'}
            </h2>
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono border inline-flex items-center gap-1 ${typeBadge.cls}`}>
              <typeBadge.Icon className="w-3 h-3" />
              {typeBadge.label}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-1 flex flex-wrap items-center gap-3">
            <span>Index: {metrics.active_index ?? '—'}</span>
            <span>Resolution: {metrics.resolution !== 'unknown' ? metrics.resolution : '—'}</span>
            <span>FPS: {metrics.fps > 0 ? metrics.fps : '—'}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${statusBadgeColor}`}>
            {cameraStateLabel}
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${detectionBadgeColor}`}>
            {detectionStateLabel}
          </span>
        </div>
      </div>

      {/* Permission Gate */}
      {permissionStatus !== 'granted' ? (
        <div className="flex-1 flex flex-col justify-center p-5 rounded-lg bg-[#090d16] border border-slate-800 space-y-3">
          <div className="flex items-start gap-3">
            {permissionStatus === 'denied' ? (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white m-0">Camera Permission Required</h3>
              <p className="text-xs text-slate-400 m-0 leading-relaxed">
                GreenWave AI requires webcam authorization for real-time YOLOv8 vehicle detection and tracking.
                No camera is activated until you grant permission.
              </p>
              {permissionError && (
                <p className="text-xs text-rose-400 font-medium m-0 pt-1">{permissionError}</p>
              )}
            </div>
          </div>
          <div>
            <button
              onClick={requestCameraPermission}
              className="px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              Grant Camera Access
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Disconnection Alert (Never silently switches camera) */}
          {metrics.active_index !== null && !metrics.camera_connected && (
            <div className="px-3 py-2 rounded-md bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Selected camera ({metrics.selected_camera_name || `Index ${metrics.active_index}`}) is unavailable.
                Waiting for reconnection — will not switch automatically.
              </span>
            </div>
          )}

          {/* 16:9 Aspect-Ratio Video Container + Live Detection Statistics Overlay */}
          <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-[#090d16] border border-slate-800 flex items-center justify-center">
            {metrics.active_index !== null ? (
              <img
                src={buildApiUrl('/cv/webcam/live')}
                alt="Live Selected USB Webcam"
                className="w-full h-full object-contain"
              />
            ) : previewIndex !== null ? (
              <img
                src={buildApiUrl(`/cv/webcam/preview/${previewIndex}`)}
                alt={`Preview Camera Index ${previewIndex}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-xs text-slate-400">Select a camera below to preview</span>
            )}

            {/* Compact Live Detection Statistics Overlay */}
            <div className="absolute bottom-2 left-2 right-2 px-2.5 py-1.5 rounded-md bg-slate-950/85 border border-slate-800/90 backdrop-blur-xs flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-200">
              <span>
                Total: <b className="text-cyan-400">{metrics.vehicle_detection_count ?? 0}</b>
              </span>
              <div className="flex items-center gap-3 text-slate-300">
                <span>Cars: <b className="text-emerald-400">{counts.car}</b></span>
                <span>Motorcycles: <b className="text-purple-400">{counts.motorcycle}</b></span>
                <span>Buses: <b className="text-amber-400">{counts.bus}</b></span>
                <span>Trucks: <b className="text-cyan-300">{counts.truck}</b></span>
              </div>
            </div>
          </div>

          {/* Camera Selection + Monitoring Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={previewIndex ?? metrics.active_index ?? ''}
                onChange={(e) => setPreviewIndex(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-md text-xs bg-[#090d16] border border-slate-700 text-slate-200"
              >
                {devices.map((dev) => (
                  <option key={dev.index} value={dev.index}>
                    [{dev.index}] {dev.name} ({dev.device_type === 'EXTERNAL_USB' ? 'External USB' : dev.device_type})
                  </option>
                ))}
              </select>

              <button
                onClick={refreshDevices}
                className="px-2.5 py-1.5 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1 cursor-pointer"
                title="Rescan cameras"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Rescan
              </button>

              <button
                disabled={confirming || previewIndex === null}
                onClick={() => {
                  const dev = devices.find((d) => d.index === previewIndex);
                  if (dev) handleUseCamera(dev);
                }}
                className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Use This Camera
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                disabled={metrics.active_index === null || metrics.monitoring_active}
                onClick={startMonitoring}
                className="px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Start Monitoring
              </button>
              <button
                disabled={!metrics.monitoring_active}
                onClick={stopMonitoring}
                className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" /> Stop Monitoring
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
