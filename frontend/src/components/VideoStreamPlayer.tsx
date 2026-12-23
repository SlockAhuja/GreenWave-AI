import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileVideo
} from 'lucide-react';
import { apiClient, isStandaloneEngineActive } from '../api/client';
import { buildApiUrl } from '../config/runtime';
import { useTheme } from '../context/ThemeContext';

export interface CvClassCounts {
  car: number;
  bus: number;
  van: number;
  motorcycle: number;
}

interface VideoStreamPlayerProps {
  onCountsUpdate?: (counts: CvClassCounts) => void;
}

export const VideoStreamPlayer: React.FC<VideoStreamPlayerProps> = ({ onCountsUpdate }) => {
  const { isDark } = useTheme();
  const [feedMode, setFeedMode] = useState<'stream' | 'sample' | 'browser-cv' | 'upload'>(
    isStandaloneEngineActive() ? 'browser-cv' : 'stream'
  );
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cvCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (feedMode !== 'browser-cv') return;

    const canvas = cvCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let tick = 0;
    const trackedVehicles = [
      { id: 101, lane: 0, y: 20, speed: 2.2, cls: 'car' as const, w: 54, h: 48, color: '#38bdf8' },
      { id: 102, lane: 1, y: 120, speed: 1.7, cls: 'bus' as const, w: 74, h: 86, color: '#34d399' },
      { id: 103, lane: 2, y: 240, speed: 2.5, cls: 'van' as const, w: 58, h: 56, color: '#fbbf24' },
      { id: 104, lane: 0, y: 210, speed: 2.1, cls: 'motorcycle' as const, w: 34, h: 36, color: '#c084fc' },
    ];
    const counts: CvClassCounts = { car: 34, bus: 5, van: 6, motorcycle: 3 };

    const drawFrame = () => {
      tick += 1;
      const w = 640;
      const h = 360;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;

      // Road background
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(0, 0, w, h);

      // Road curbs & lanes
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(110, 0);
      ctx.lineTo(110, h);
      ctx.moveTo(530, 0);
      ctx.lineTo(530, h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 16]);
      ctx.beginPath();
      ctx.moveTo(250, 0);
      ctx.lineTo(250, h);
      ctx.moveTo(390, 0);
      ctx.lineTo(390, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Signal cycle
      const cyclePos = tick % 300;
      const phase = cyclePos < 130 ? 'RED' : cyclePos < 260 ? 'GREEN' : 'YELLOW';
      const sigColor = phase === 'RED' ? '#ef4444' : phase === 'GREEN' ? '#10b981' : '#f59e0b';

      // Stop line
      ctx.strokeStyle = phase === 'RED' ? '#ef4444' : '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(110, 260);
      ctx.lineTo(530, 260);
      ctx.stroke();

      ctx.fillStyle = phase === 'RED' ? '#fca5a5' : '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('VIRTUAL STOP LINE (ACTIVE MONITOR)', 120, 250);

      // Signal head box
      ctx.fillStyle = '#090d16';
      ctx.fillRect(550, 20, 72, 72);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(550, 20, 72, 72);
      ctx.fillStyle = sigColor;
      ctx.beginPath();
      ctx.arc(586, 48, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(phase, 586, 82);
      ctx.textAlign = 'left';

      // Move & draw tracked vehicles + ByteTrack bounding boxes
      const laneX = [145, 285, 425];
      trackedVehicles.forEach((v) => {
        const shouldStop = phase === 'RED' && v.y + v.h >= 242 && v.y + v.h <= 258;
        if (!shouldStop) {
          v.y += v.speed;
        }
        if (v.y > h + 20) {
          v.y = -v.h - 20;
          v.id += 4;
          counts[v.cls] += 1;
          onCountsUpdate?.({ ...counts });
        }

        const x = laneX[v.lane];
        // Vehicle body
        ctx.fillStyle = v.color;
        ctx.fillRect(x, v.y, v.w, v.h);

        // ByteTrack bounding box & ID label
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 4, v.y - 4, v.w + 8, v.h + 8);
        ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
        ctx.fillRect(x - 4, Math.max(0, v.y - 20), 115, 16);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(`ID ${v.id} ${v.cls.toUpperCase()}`, x, Math.max(12, v.y - 8));
      });

      animId = window.requestAnimationFrame(drawFrame);
    };

    animId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(animId);
  }, [feedMode, onCountsUpdate]);

  const processFile = async (file: File) => {
    setIsUploading(true);
    try {
      const res = await apiClient.uploadVideo(file);
      setUploadResult(res);
      if (res?.class_breakdown && onCountsUpdate) {
        onCountsUpdate({
          car: res.class_breakdown.car || 0,
          bus: res.class_breakdown.bus || 0,
          van: res.class_breakdown.van || 0,
          motorcycle: (res.class_breakdown.motorcycle || 0) + (res.class_breakdown.truck || 0),
        });
      }
      setFeedMode('upload');
    } catch (err: any) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div
      className={`border rounded-2xl p-5 shadow-sm transition-colors ${
        isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'
      }`}
    >
      {/* Header and Source Selector */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 m-0">
            <Camera className="w-5 h-5 text-emerald-500" />
            Live Intersection Computer Vision Stream
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 m-0 mt-0.5">
            Vehicle detection, ByteTrack tracking, class counting, and calibrated stop line monitoring.
          </p>
        </div>

        {/* Source Toggle */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
          {!isStandaloneEngineActive() && (
            <>
              <button
                onClick={() => setFeedMode('stream')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                  feedMode === 'stream'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Live MJPEG Feed
              </button>
              <button
                onClick={() => setFeedMode('sample')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                  feedMode === 'sample'
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-400/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sample MP4
              </button>
            </>
          )}
          <button
            onClick={() => setFeedMode('browser-cv')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
              feedMode === 'browser-cv'
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Interactive CV Feed
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1 ${
              feedMode === 'upload'
                ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Video
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/avi,video/mov,video/mkv,video/webm"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>
      </div>

      {/* Main Video Viewport & Drag Zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl overflow-hidden border bg-black aspect-video flex items-center justify-center transition-all ${
          dragOver ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-slate-800'
        }`}
      >
        {feedMode === 'stream' && (
          <img
            src={buildApiUrl('/video/stream_feed')}
            alt="Live Stream Feed"
            className="w-full h-full object-contain"
            onError={() => {
              setFeedMode('browser-cv');
            }}
          />
        )}

        {feedMode === 'sample' && (
          <video
            src={buildApiUrl('/video/sample')}
            controls
            autoPlay
            loop
            muted
            className="w-full h-full object-contain"
            onError={() => setFeedMode('browser-cv')}
          />
        )}

        {feedMode === 'browser-cv' && (
          <canvas ref={cvCanvasRef} className="w-full h-full object-contain block" />
        )}

        {feedMode === 'upload' && uploadResult && (
          uploadResult.local_video_url ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                src={uploadResult.local_video_url}
                controls
                autoPlay
                loop
                muted
                className="w-full h-full object-contain"
              />
              <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-black/80 border border-emerald-500/40 text-xs font-mono text-emerald-300">
                Loaded "{uploadResult.filename}" • {uploadResult.cv_engine}
              </div>
            </div>
          ) : (
            <div className="p-6 text-center max-w-lg">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
              <h4 className="text-base font-bold text-white mb-1">
                Video "{uploadResult.filename}" Processed!
              </h4>
              <p className="text-xs text-slate-400 mb-4 font-mono">
                Resolution: {uploadResult.video_properties.resolution} • Total Vehicles Counted: {uploadResult.total_vehicles_counted}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                {Object.entries(uploadResult.class_breakdown).map(([cls, cnt]: [string, any]) => (
                  <div key={cls} className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg">
                    <span className="text-slate-400 uppercase text-[10px] block">{cls}</span>
                    <span className="text-white font-bold text-sm">{cnt}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setFeedMode('browser-cv')}
                className="mt-4 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
              >
                Back to Live CV Feed
              </button>
            </div>
          )
        )}

        {isUploading && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-4 text-center">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mb-2" />
            <span className="text-xs text-white font-mono font-semibold">Running Vehicle Detection on Upload...</span>
            <span className="text-[11px] text-slate-400 mt-1">Extracting tracks, bounding boxes and stop-bar telemetry</span>
          </div>
        )}

        {dragOver && (
          <div className="absolute inset-0 bg-emerald-950/80 border-2 border-dashed border-emerald-400 flex flex-col items-center justify-center pointer-events-none">
            <FileVideo className="w-12 h-12 text-emerald-400 mb-2 animate-bounce" />
            <span className="text-sm font-bold text-white font-mono">Drop Video File to Analyze</span>
          </div>
        )}

        {/* HUD Top Overlay */}
        <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
          <div className="px-2.5 py-1 rounded-md bg-black/80 border border-slate-700 text-[11px] font-mono text-emerald-400 flex items-center gap-1.5 backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {feedMode === 'browser-cv' ? 'Browser CV + ByteTrack Sim' : 'YOLOv8 + ByteTrack Active'}
          </div>
          <div className="px-2.5 py-1 rounded-md bg-black/80 border border-slate-700 text-[11px] font-mono text-slate-300 backdrop-blur-xs">
            Node: <span className="text-white font-bold">INT_1 (West Gateway)</span>
          </div>
        </div>

        {/* Camera Geometry / Calibration Status */}
        <div className="absolute bottom-3 right-3 pointer-events-none">
          <div className="px-2.5 py-1 rounded-md bg-black/85 border border-amber-800/80 text-[10px] font-mono text-amber-300 flex items-center gap-1.5 backdrop-blur-xs">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
            Camera Uncalibrated: Real speed estimation suppressed per safety rules
          </div>
        </div>
      </div>
    </div>
  );
};
