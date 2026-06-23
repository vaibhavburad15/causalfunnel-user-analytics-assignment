import type { AnalyticsEvent, HealthStatus, SessionSummary } from './types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

async function responseMessage(response: Response) {
  const text = await response.text();

  if (!text) {
    return `Request failed with ${response.status}`;
  }

  try {
    const parsed = JSON.parse(text) as { message?: string; error?: string };
    return [parsed.message, parsed.error].filter(Boolean).join(': ') || text;
  } catch {
    return text;
  }
}

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);

  if (!response.ok) {
    throw new Error(await responseMessage(response));
  }

  return response.json() as Promise<T>;
}

export function getHealth() {
  return request<HealthStatus>('/health');
}

export function getSessions() {
  return request<SessionSummary[]>('/api/sessions');
}

export function getSessionEvents(sessionId: string) {
  return request<AnalyticsEvent[]>(`/api/sessions/${encodeURIComponent(sessionId)}/events`);
}

export function getPages() {
  return request<string[]>('/api/pages');
}

export function getClicks(pageUrl: string) {
  return request<AnalyticsEvent[]>(`/api/clicks?pageUrl=${encodeURIComponent(pageUrl)}`);
}
