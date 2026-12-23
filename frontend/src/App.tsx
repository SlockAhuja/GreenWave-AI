import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { MobileDrawer } from './components/MobileDrawer';
import { OverviewPage } from './pages/OverviewPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { HardwarePrototypePage } from './pages/HardwarePrototypePage';
import { SignalCoordinationPage } from './pages/SignalCoordinationPage';
import { AiPredictionPage } from './pages/AiPredictionPage';
import { ViolationMonitoringPage } from './pages/ViolationMonitoringPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { OverviewStats, CorridorLiveState, Intersection } from './types/traffic';
import { apiClient, isStandaloneEngineActive } from './api/client';
import { buildWsUrl, getConfiguredBackendBase, hasExplicitBackend } from './config/runtime';
import { browserEngine } from './engine/simulationEngine';
import { WifiOff } from 'lucide-react';

export const App: React.FC = () => {
  // Navigation & Layout State
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // Core Traffic State
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [corridorState, setCorridorState] = useState<CorridorLiveState | null>(null);
  const [intersections, setIntersections] = useState<Intersection[]>([]);
  const [pendingViolationsCount, setPendingViolationsCount] = useState<number>(0);

  // Verified Connection & Health State
  const [backendStatus, setBackendStatus] = useState<{ status: string; latencyMs: number }>({
    status: hasExplicitBackend() ? 'checking' : 'STANDALONE',
    latencyMs: 0,
  });
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // References for WebSocket & Cleanup
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const isUnmountedRef = useRef<boolean>(false);

  // Fetch initial / refreshed data
  const fetchData = useCallback(async () => {
    try {
      const [ov, ints, sim, violations] = await Promise.all([
        apiClient.getOverview().catch(() => null),
        apiClient.getIntersections().catch(() => []),
        apiClient.getSimulationState().catch(() => null),
        apiClient.getViolations('PENDING_REVIEW').catch(() => []),
      ]);

      if (!isUnmountedRef.current) {
        if (ov) setOverview(ov);
        if (ints && ints.length > 0) setIntersections(ints);
        if (sim) setCorridorState(sim);
        if (violations) setPendingViolationsCount(violations.length);
      }
    } catch (err: any) {
      console.warn('Data fetch notice:', err.message);
    }
  }, []);

  // Verified backend ping (switches smoothly to browser standalone mode on Netlify)
  const checkBackendConnectivity = useCallback(async () => {
    const health = await apiClient.checkHealth();
    if (isUnmountedRef.current) return;

    setBackendStatus({ status: health.status, latencyMs: health.latencyMs });
    if (health.status === 'DISCONNECTED' && getConfiguredBackendBase()) {
      setConnectionError(
        `Configured backend (${getConfiguredBackendBase()}) is unreachable — running in Browser Standalone Fallback mode.`
      );
    } else {
      setConnectionError(null);
    }
  }, []);

  useEffect(() => {
    isUnmountedRef.current = false;

    const unsubscribeStandalone = browserEngine.subscribe((liveState) => {
      if (!isUnmountedRef.current && isStandaloneEngineActive()) {
        setCorridorState(liveState);
        const ov = browserEngine.getOverview();
        setOverview(ov);
        setIntersections(ov.intersections);
        setPendingViolationsCount(browserEngine.getViolations('PENDING_REVIEW').length);
      }
    });

    const connectWebSocket = () => {
      if (isUnmountedRef.current || isStandaloneEngineActive() || !hasExplicitBackend()) return;

      try {
        const ws = new WebSocket(buildWsUrl('/ws/traffic'));
        socketRef.current = ws;

        ws.onopen = () => {
          if (isUnmountedRef.current) return;
          reconnectAttemptsRef.current = 0;
          setBackendStatus((prev) => ({ ...prev, status: 'CONNECTED' }));
        };

        ws.onmessage = (event) => {
          if (isUnmountedRef.current) return;
          try {
            const data: CorridorLiveState = JSON.parse(event.data);
            setCorridorState(data);
          } catch (e) {
            console.error('WebSocket parse error:', e);
          }
        };

        ws.onerror = () => {
          // Graceful fallback handled in onclose / polling
        };

        ws.onclose = () => {
          if (isUnmountedRef.current) return;
          socketRef.current = null;
          if (isStandaloneEngineActive()) return;

          const backoff = Math.min(2000 * Math.pow(1.5, reconnectAttemptsRef.current), 8000);
          reconnectAttemptsRef.current += 1;

          reconnectTimeoutRef.current = window.setTimeout(() => {
            connectWebSocket();
          }, backoff);
        };
      } catch {
        // Fallback to browser standalone engine
      }
    };

    checkBackendConnectivity().then(() => {
      fetchData();
      if (!isStandaloneEngineActive()) {
        connectWebSocket();
      }
    });

    const pollInterval = window.setInterval(() => {
      if (isStandaloneEngineActive()) return;
      apiClient
        .getOverview()
        .then((res) => {
          if (!isUnmountedRef.current && res) setOverview(res);
        })
        .catch(() => {});

      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        apiClient
          .getSimulationState()
          .then((res) => {
            if (!isUnmountedRef.current && res) setCorridorState(res);
          })
          .catch(() => {});
      }
    }, 1500);

    const healthInterval = window.setInterval(() => {
      checkBackendConnectivity();
    }, 8000);

    return () => {
      isUnmountedRef.current = true;
      unsubscribeStandalone();
      window.clearInterval(pollInterval);
      window.clearInterval(healthInterval);
      if (reconnectTimeoutRef.current !== null) {
        window.clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [checkBackendConnectivity, fetchData]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        backendStatus={backendStatus}
        simulationRunning={corridorState?.simulation_running ?? false}
        violationCount={pendingViolationsCount}
      />

      <MobileDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        violationCount={pendingViolationsCount}
      />

      <div
        className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'md:pl-20' : 'md:pl-64'
        }`}
      >
        <Header
          activeTab={activeTab}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleMobileMenu={() => setIsMobileDrawerOpen(true)}
          backendStatus={backendStatus}
          simulationRunning={corridorState?.simulation_running ?? false}
          dataSourceMode={corridorState?.data_source_mode || 'BROWSER_MICRO_SIMULATION'}
          controllerType={corridorState?.controller_type || 'COORDINATED_GREENWAVE'}
          onRefresh={fetchData}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {connectionError && (
            <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between gap-3 shadow-sm animate-fade-in">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{connectionError}</span>
              </div>
              <button
                onClick={checkBackendConnectivity}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
              >
                Retry Ping
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewPage
              overview={overview}
              corridorState={corridorState}
              onRefresh={fetchData}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'live-monitoring' && <LiveMonitoringPage />}

          {activeTab === 'hardware-prototype' && <HardwarePrototypePage />}

          {activeTab === 'coordination' && (
            <SignalCoordinationPage
              corridorState={corridorState}
              intersections={intersections}
              onRefresh={fetchData}
            />
          )}

          {activeTab === 'ai-prediction' && <AiPredictionPage />}

          {activeTab === 'violations' && <ViolationMonitoringPage />}

          {activeTab === 'analytics' && <AnalyticsPage />}

          {activeTab === 'settings' && <SettingsPage />}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b1120] py-4 px-6 text-center text-xs text-slate-500 transition-colors">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span className="font-medium text-slate-600 dark:text-slate-400">
              GreenWave AI — Intelligent Traffic Signal Coordination Platform
            </span>
            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
              Compliant with FHWA, MUTCD & ITE Kinematic Timing Standards •{' '}
              {backendStatus.status === 'CONNECTED' ? 'Live FastAPI Engine' : 'Standalone Browser Engine'}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default App;
