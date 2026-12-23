import React, { useState, useEffect } from 'react';
import {
  Car,
  Truck,
  Bus,
  Bike,
  Database,
  Info,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Cpu,
  Layers,
  Activity
} from 'lucide-react';
import { VideoStreamPlayer, CvClassCounts } from '../components/VideoStreamPlayer';
import { CameraSetupPanel } from '../components/CameraSetupPanel';
import { apiClient } from '../api/client';

export const LiveMonitoringPage: React.FC = () => {
  const [uadetracInfo, setUadetracInfo] = useState<any>(null);
  const [cvStatus, setCvStatus] = useState<any>(null);
  const [counts, setCounts] = useState<CvClassCounts>({ car: 34, bus: 5, van: 6, motorcycle: 3 });
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      apiClient.getUaDetracInfo().catch(() => null),
      apiClient.getCvStatus().catch(() => null)
    ]).then(([uadetrac, cv]) => {
      if (mounted) {
        setUadetracInfo(uadetrac);
        setCvStatus(cv);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Page Context Banner */}
      <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 mt-0.5">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white m-0">
                  Computer Vision & Traffic Stream Ingestion
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  YOLOv8 + BYTETRACK
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 mb-0 leading-relaxed">
                Processes video frames with bounding box localization, vehicle classification, virtual stop-line occupancy, and headway detection.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300">
              Inference Mode: <span className="font-bold text-cyan-600 dark:text-cyan-400">{cvStatus?.cv_backend || 'YOLOv8 nano (PyTorch / Fallback)'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Shared USB Webcam Authorization, Selection & Live Detection */}
      <CameraSetupPanel />

      {/* Video Stream & Player Centerpiece with Drag-and-Drop and Fallback notice */}
      <VideoStreamPlayer onCountsUpdate={setCounts} />

      {/* Analytics and CV Detection Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3 shadow-sm transition-colors">
          <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 shrink-0">
            <Car className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-mono block">Passenger Cars</span>
            <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">{counts.car} counted</span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-medium">
              {Math.round((counts.car / Math.max(1, counts.car + counts.bus + counts.van + counts.motorcycle)) * 100)}% of traffic stream
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3 shadow-sm transition-colors">
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Bus className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-mono block">Transit Buses</span>
            <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">{counts.bus} counted</span>
            <span className="text-[10px] text-cyan-600 dark:text-cyan-400 block font-medium">Transit priority weight: 2.0</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3 shadow-sm transition-colors">
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 shrink-0">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-mono block">Vans & Freight</span>
            <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">{counts.van} counted</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">Heavy vehicle factor: 1.5</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3 shadow-sm transition-colors">
          <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-600 dark:text-purple-400 shrink-0">
            <Bike className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-mono block">Two-Wheelers</span>
            <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">{counts.motorcycle} counted</span>
            <span className="text-[10px] text-purple-600 dark:text-purple-400 block font-medium">Platoon filtering allowance</span>
          </div>
        </div>
      </div>

      {/* Scientific Provenance & Architecture Transparency */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Real vs Fallback Notice */}
        <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3 transition-colors">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
              Model Pipeline & Calibration
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed m-0">
            Vehicle detection uses <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-900 font-mono text-cyan-600 dark:text-cyan-300">yolov8n.pt</code> trained on MS COCO traffic classes (car, bus, truck, motorcycle). Real-time tracking applies ByteTrack association matrices.
          </p>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">YOLO Model Status:</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {cvStatus?.model_loaded ? 'LOADED & READY' : 'SIMULATED CV ACTIVE'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Inference Device:</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{cvStatus?.device || 'CPU (Direct)'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Confidence Threshold:</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">0.45</span>
            </div>
          </div>
        </div>

        {/* Dataset Integration Guide */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm transition-colors">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white m-0">
                UA-DETRAC Benchmark Dataset Integration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                Multi-vehicle detection and tracking benchmark under real-world weather and occlusion conditions.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 font-medium block mb-1">Local Dataset Directory:</span>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${uadetracInfo?.is_installed ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">
                    {uadetracInfo?.is_installed ? 'UA-DETRAC SEQUENCES LOCATED' : 'READY FOR DATASET INGESTION'}
                  </span>
                </div>
                <code className="text-cyan-700 dark:text-cyan-300 font-mono text-[11px] block mt-1 break-all">
                  {uadetracInfo?.dataset_directory || 'backend/data/uadetrac'}
                </code>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span className="text-[11px] leading-relaxed">
                  <strong>Scientific Notice:</strong> UA-DETRAC provides ground truth bounding boxes and vehicle trajectories. Stop-line violations are calculated by combining virtual geometry with correlated signal timings.
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-2">
              <div>
                <span className="text-slate-800 dark:text-slate-200 font-semibold block mb-1">Setup Sequence:</span>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                  {uadetracInfo?.download_instructions?.map((inst: string, i: number) => (
                    <li key={i}>{inst}</li>
                  )) || (
                    <>
                      <li>Download Insight-MVT_Annotation_Train sequence</li>
                      <li>Extract MP4 / frame sequences into data/uadetrac</li>
                      <li>Run inference with target video selector</li>
                    </>
                  )}
                </ol>
              </div>

              <div className="pt-2">
                <a
                  href="https://detrac-db.rit.albany.edu/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Visit Official UA-DETRAC Portal ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
