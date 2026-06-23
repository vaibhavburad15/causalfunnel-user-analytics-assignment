export type EventType = 'page_view' | 'click';

export interface AnalyticsEvent {
  _id: string;
  session_id: string;
  event_type: EventType;
  page_url: string;
  timestamp: string;
  click_x: number | null;
  click_y: number | null;
  viewport_width?: number | null;
  viewport_height?: number | null;
  document_width?: number | null;
  document_height?: number | null;
  scroll_x?: number | null;
  scroll_y?: number | null;
}

export interface SessionSummary {
  session_id: string;
  total_events: number;
  page_views: number;
  clicks: number;
  first_event_at: string;
  last_event_at: string;
  page_urls: string[];
}

export interface HealthStatus {
  ok: boolean;
  database: 'connected' | 'connecting' | 'disconnected' | 'disconnecting';
}
