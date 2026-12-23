/**
 * Runtime endpoint resolution for GreenWave AI.
 * Supports:
 * 1. User-configured remote backend URL (saved in localStorage via Settings)
 * 2. Build-time VITE_API_BASE_URL environment variable
 * 3. Same-origin Vite dev proxy on localhost / 127.0.0.1
 * 4. Automatic standalone browser engine fallback on static hosts (e.g., Netlify)
 */

const BACKEND_URL_STORAGE_KEY = 'greenwave-backend-url';

export type EngineMode = 'backend' | 'standalone';

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function getSavedBackendUrl(): string {
  try {
    return normalizeBaseUrl(localStorage.getItem(BACKEND_URL_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function setSavedBackendUrl(url: string): void {
  try {
    const normalized = normalizeBaseUrl(url);
    if (normalized) {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getConfiguredBackendBase(): string {
  const saved = getSavedBackendUrl();
  if (saved) return saved;
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
  return normalizeBaseUrl(envUrl);
}

export function isLocalDevOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function hasExplicitBackend(): boolean {
  return Boolean(getConfiguredBackendBase()) || isLocalDevOrigin();
}

export function buildApiUrl(apiPath: string): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const fullPath = cleanPath.startsWith('/api') ? cleanPath : `/api${cleanPath}`;
  const base = getConfiguredBackendBase();
  return base ? `${base}${fullPath}` : fullPath;
}

export function buildWsUrl(wsPath = '/ws/traffic'): string {
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const base = getConfiguredBackendBase();
  if (base) {
    const parsed = new URL(base);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}${cleanPath}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${cleanPath}`;
}

