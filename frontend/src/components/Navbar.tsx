import React from 'react';
import {
  Activity,
  Radio,
  Sliders,
  Cpu,
  ShieldAlert,
  BarChart3,
  Waves
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  controllerType: string;
  simulationRunning: boolean;
  dataSourceMode: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  controllerType,
  simulationRunning,
  dataSourceMode
}) => {
  const navItems = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'live-monitoring', label: 'Live Monitoring', icon: Radio },
    { id: 'coordination', label: 'Signal Coordination', icon: Sliders },
    { id: 'ai-prediction', label: 'AI Prediction', icon: Cpu },
    { id: 'violations', label: 'Violation Monitoring', icon: ShieldAlert },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  ];

  return (
    <header className="border-b border-slate-800 bg-[#0b1120]/95 backdrop-blur-md sticky top-0 z-40 px-4 lg:px-8 py-3">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Brand & System Title */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 glow-green">
            <Waves className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white m-0">GreenWave AI</h1>
              <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/60">
                PROTOTYPE v1.0
              </span>
            </div>
            <p className="text-xs text-slate-400 m-0">Predictive Arterial Signal Coordination Platform</p>
          </div>
        </div>

        {/* Status Indicators */}
        <div className="flex items-center gap-3 text-xs flex-wrap justify-center">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
            <span className={`w-2 h-2 rounded-full ${simulationRunning ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
            <span className="text-slate-400 font-medium">Engine:</span>
            <span className={simulationRunning ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
              {simulationRunning ? 'LIVE SIMULATING' : 'PAUSED'}
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
            <span className="text-slate-400 font-medium">Controller:</span>
            <span className={controllerType === 'COORDINATED_GREENWAVE' ? 'text-cyan-400 font-semibold' : 'text-slate-300 font-semibold'}>
              {controllerType === 'COORDINATED_GREENWAVE' ? 'GREENWAVE AI' : 'FIXED BASELINE'}
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
            <span className="text-slate-400 font-medium">Source:</span>
            <span className="text-indigo-400 font-semibold uppercase">{dataSourceMode.replace(/_/g, ' ')}</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="max-w-7xl mx-auto mt-3 pt-2 border-t border-slate-800/60 flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`} />
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
