import React from 'react';
import {
  Activity,
  Radio,
  Sliders,
  Cpu,
  ShieldAlert,
  BarChart3,
  Settings,
  Waves,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  Play,
  Pause
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  backendStatus: { status: string; latencyMs: number };
  simulationRunning: boolean;
  violationCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isCollapsed,
  setIsCollapsed,
  backendStatus,
  simulationRunning,
  violationCount
}) => {
  const { theme, isDark, toggleTheme } = useTheme();

  const navItems = [
    { id: 'overview', label: 'Overview', icon: Activity, description: 'Corridor KPIs & Status' },
    { id: 'hardware-prototype', label: 'Hardware Prototype', icon: Radio, description: 'USB Webcam, ROI & Arduino/ESP' },
    { id: 'live-monitoring', label: 'Live Monitoring', icon: Radio, description: 'Computer Vision & CV Stream' },
    { id: 'coordination', label: 'Signal Coordination', icon: Sliders, description: '3-Intersection Arterial' },
    { id: 'ai-prediction', label: 'AI Prediction', icon: Cpu, description: 'Progression & Timing Optimization' },
    { id: 'violations', label: 'Violation Monitoring', icon: ShieldAlert, description: 'Stop-Bar Transgression Review', badge: violationCount > 0 ? violationCount : undefined },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, description: 'Performance Comparisons' },
    { id: 'settings', label: 'System Settings', icon: Settings, description: 'Corridor & Platform Parameters' },
  ];

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-30 flex flex-col transition-all duration-300 ease-in-out border-r ${
        isCollapsed ? 'w-20' : 'w-64'
      } ${
        isDark
          ? 'bg-[#0b1120] border-slate-800 text-slate-200'
          : 'bg-white border-slate-200 text-slate-800 shadow-sm'
      }`}
      aria-label="Sidebar navigation"
    >
      {/* Brand & Logo Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-500 dark:text-emerald-400 glow-green">
            <Waves className="w-5 h-5 animate-pulse" />
          </div>
          {!isCollapsed && (
            <div className="truncate">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">GreenWave AI</span>
                <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800">
                  ITS
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate m-0">
                Arterial Coordination
              </p>
            </div>
          )}
        </div>

        {/* Desktop Collapse Toggle */}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hidden md:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Nav Items List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1 scrollbar-none" aria-label="Main Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`sidebar-nav-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer text-left relative group ${
                isActive
                  ? isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'}`} />
              {!isCollapsed && (
                <div className="flex-1 truncate flex items-center justify-between">
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-300 dark:border-rose-800">
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
              {isCollapsed && item.badge !== undefined && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Info: Connection & Theme Controls */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
          }`}
          aria-label={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
          title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
        >
          <div className="flex items-center gap-2">
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
            {!isCollapsed && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
          </div>
          {!isCollapsed && (
            <span className="text-[10px] font-mono uppercase text-slate-400">
              {theme}
            </span>
          )}
        </button>

        {/* Live System Badges (Collapsed vs Expanded) */}
        {!isCollapsed && (
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/70 text-[11px] space-y-1.5 font-mono">
            {/* Backend Verification */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Engine Mode:</span>
              <div className="flex items-center gap-1.5">
                {backendStatus.status === 'CONNECTED' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{backendStatus.latencyMs}ms</span>
                  </>
                ) : backendStatus.status === 'STANDALONE' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
                    <span className="text-cyan-700 dark:text-cyan-400 font-semibold">Browser</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">Fallback</span>
                  </>
                )}
              </div>
            </div>

            {/* Simulation Status */}
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Simulation:</span>
              <div className="flex items-center gap-1.5">
                {simulationRunning ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <Play className="w-2.5 h-2.5 fill-current" /> Running
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                    <Pause className="w-2.5 h-2.5 fill-current" /> Paused
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
