/**
 * Decoupled HTTP API client for ServiGastro Frontend (Vite/React) -> NestJS API.
 * Uses `VITE_API_URL` when deployed on separate origins (e.g., https://api.servigastro.co)
 * or falls back seamlessly to relative `/api/...` when proxied via Vite dev server or Nginx.
 */
const RAW_API_BASE = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!RAW_API_BASE) {
    return normalized;
  }
  return `${RAW_API_BASE}${normalized}`;
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), {
    credentials: "include",
    ...init,
  });
}

export function getRealtimeBaseUrl(): string | undefined {
  return RAW_API_BASE || undefined;
}
