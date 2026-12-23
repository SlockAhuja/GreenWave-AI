import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { buildApiUrl } from '../config/runtime';

export type CameraPermissionState = 'prompt' | 'granted' | 'denied';

export interface CameraDeviceInfo {
  index: number;
  name: string;
  device_type: 'EXTERNAL_USB' | 'INTEGRATED' | 'VIRTUAL' | string;
  resolution: string;
  active: boolean;
  status: string;
}

export interface SharedCameraMetrics {
  authorized: boolean;
  monitoring_active: boolean;
  camera_connected: boolean;
  active_index: number | null;
  selected_camera_name: string | null;
  selected_device_type: string | null;
  resolution: string;
  fps: number;
  provenance: string;
  vehicle_detection_count: number;
  class_counts?: {
    car: number;
    motorcycle: number;
    bus: number;
    truck: number;
  };
  intersection_1_count: number;
  connecting_road_count: number;
  intersection_2_count: number;
  queue_length: number;
  traffic_density: number;
  dominant_direction: string;
  predicted_arrival_s: number | null;
  arrival_status: string;
  greenwave_status: string;
  optimization_strategy?: string;
  decision_reason?: string;
  recommended_g1_ms?: number;
  recommended_g2_ms?: number;
  intersection_1_metrics?: {
    vehicle_count: number;
    queue_length: number;
    traffic_density: number;
    arrival_rate_vpm: number;
    estimated_wait_s: number;
    condition: string;
  };
  intersection_2_metrics?: {
    vehicle_count: number;
    queue_length: number;
    traffic_density: number;
    arrival_rate_vpm: number;
    estimated_wait_s: number;
    condition: string;
  };
}

interface CameraContextValue {
  permissionStatus: CameraPermissionState;
  permissionError: string | null;
  devices: CameraDeviceInfo[];
  selectedCamera: CameraDeviceInfo | null;
  previewIndex: number | null;
  setPreviewIndex: (idx: number | null) => void;
  metrics: SharedCameraMetrics;
  cameraStateLabel: 'Permission Required' | 'Camera Connected' | 'Camera Disconnected';
  detectionStateLabel: 'Detection Running' | 'Detection Stopped';
  requestCameraPermission: () => Promise<boolean>;
  refreshDevices: () => Promise<void>;
  selectCamera: (device: CameraDeviceInfo) => Promise<boolean>;
  startMonitoring: () => Promise<void>;
  stopMonitoring: () => Promise<void>;
}

const SELECTED_CAM_KEY = 'greenwave-selected-camera';

const DEFAULT_METRICS: SharedCameraMetrics = {
  authorized: false,
  monitoring_active: false,
  camera_connected: false,
  active_index: null,
  selected_camera_name: null,
  selected_device_type: null,
  resolution: 'unknown',
  fps: 0,
  provenance: 'WAITING_FOR_AUTHORIZATION',
  vehicle_detection_count: 0,
  intersection_1_count: 0,
  connecting_road_count: 0,
  intersection_2_count: 0,
  queue_length: 0,
  traffic_density: 0,
  dominant_direction: 'UNKNOWN',
  predicted_arrival_s: null,
  arrival_status: 'CALIBRATION_NOT_SET',
  greenwave_status: 'IDLE',
};

const CameraContext = createContext<CameraContextValue | undefined>(undefined);

export const CameraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [permissionStatus, setPermissionStatus] = useState<CameraPermissionState>('prompt');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<CameraDeviceInfo | null>(() => {
    try {
      const raw = localStorage.getItem(SELECTED_CAM_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<SharedCameraMetrics>(DEFAULT_METRICS);

  const refreshDevices = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl('/cv/webcam/devices'));
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.devices)) {
        setDevices(data.devices);
        const usb = data.devices.find((d: CameraDeviceInfo) => d.device_type === 'EXTERNAL_USB');
        if (previewIndex === null && data.devices.length > 0) {
          setPreviewIndex((usb || data.devices[0]).index);
        }
      }
    } catch {
      // Backend offline
    }
  }, [previewIndex]);

  const requestCameraPermission = useCallback(async (): Promise<boolean> => {
    setPermissionError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionStatus('denied');
      setPermissionError('Browser does not support camera access (navigator.mediaDevices unavailable).');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      // Release browser track immediately so the single backend OpenCV manager owns the USB device
      stream.getTracks().forEach((t) => t.stop());
      setPermissionStatus('granted');

      await fetch(buildApiUrl('/cv/webcam/authorize'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorized: true }),
      });

      await refreshDevices();
      return true;
    } catch (err: any) {
      setPermissionStatus('denied');
      setPermissionError(
        err?.name === 'NotAllowedError'
          ? 'Camera access was denied. Enable Camera permission in your browser site settings (click the lock/camera icon in the address bar) and retry.'
          : `Camera access failed: ${err?.message || 'Unknown error'}`
      );
      return false;
    }
  }, [refreshDevices]);

  // Check permission status on mount without activating the camera
  useEffect(() => {
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => {
          if (res.state === 'granted') {
            setPermissionStatus('granted');
            fetch(buildApiUrl('/cv/webcam/authorize'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ authorized: true }),
            })
              .then(() => refreshDevices())
              .catch(() => {});
          } else if (res.state === 'denied') {
            setPermissionStatus('denied');
          }
        })
        .catch(() => {});
    }
  }, [refreshDevices]);

  const selectCamera = useCallback(async (device: CameraDeviceInfo): Promise<boolean> => {
    try {
      const res = await fetch(buildApiUrl('/cv/webcam/select'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          index: device.index,
          camera_name: device.name,
          device_type: device.device_type,
        }),
      });
      const data = await res.json();
      setSelectedCamera(device);
      try {
        localStorage.setItem(SELECTED_CAM_KEY, JSON.stringify(device));
      } catch {
        // Ignore storage error
      }
      return Boolean(data.success);
    } catch {
      return false;
    }
  }, []);

  const startMonitoring = useCallback(async () => {
    const res = await fetch(buildApiUrl('/cv/webcam/start'), { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setMetrics((prev) => ({ ...prev, ...data }));
    }
  }, []);

  const stopMonitoring = useCallback(async () => {
    const res = await fetch(buildApiUrl('/cv/webcam/stop'), { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setMetrics((prev) => ({ ...prev, ...data }));
    }
  }, []);

  // Single shared metrics poller across all dashboard modules
  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(buildApiUrl('/cv/webcam/metrics'));
        if (res.ok) {
          const data = await res.json();
          setMetrics(data);
        }
      } catch {
        // Backend offline
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const cameraStateLabel: CameraContextValue['cameraStateLabel'] =
    permissionStatus !== 'granted'
      ? 'Permission Required'
      : metrics.camera_connected
      ? 'Camera Connected'
      : 'Camera Disconnected';

  const detectionStateLabel: CameraContextValue['detectionStateLabel'] = metrics.monitoring_active
    ? 'Detection Running'
    : 'Detection Stopped';

  return (
    <CameraContext.Provider
      value={{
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
      }}
    >
      {children}
    </CameraContext.Provider>
  );
};

export function useCamera(): CameraContextValue {
  const ctx = useContext(CameraContext);
  if (!ctx) throw new Error('useCamera must be used inside CameraProvider');
  return ctx;
}

