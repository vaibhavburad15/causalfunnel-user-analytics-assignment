import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Flame,
  MousePointerClick,
  RefreshCw,
  Route,
  Server,
  XCircle
} from 'lucide-react';
import { getClicks, getHealth, getPages, getSessionEvents, getSessions } from './api';
import type { AnalyticsEvent, HealthStatus, SessionSummary } from './types';

type ViewMode = 'sessions' | 'heatmap' | 'demo';

const formatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});

function formatDate(value?: string | null) {
  return value ? formatter.format(new Date(value)) : '-';
}

function formatSessionId(value: string) {
  if (value.length <= 18) {
    return value;
  }

  return `${value.slice(0, 12)}...${value.slice(-6)}`;
}

function getPageLabel(value: string) {
  try {
    const url = new URL(value);
    return `${url.pathname}${url.search || ''}` || url.hostname;
  } catch {
    return value;
  }
}

function StatTile({
  label,
  value,
  icon: Icon
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
}) {
  return (
    <div className="stat-tile">
      <Icon aria-hidden="true" size={20} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusPill({ health }: { health: HealthStatus | null }) {
  const connected = health?.database === 'connected';

  return (
    <span className={`status-pill ${connected ? 'is-online' : 'is-offline'}`}>
      {connected ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
      MongoDB {health?.database ?? 'checking'}
    </span>
  );
}

export function App() {
  const [view, setView] = useState<ViewMode>('sessions');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [sessionEvents, setSessionEvents] = useState<AnalyticsEvent[]>([]);
  const [pages, setPages] = useState<string[]>([]);
  const [selectedPage, setSelectedPage] = useState('');
  const [clicks, setClicks] = useState<AnalyticsEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedSession = sessions.find((session) => session.session_id === selectedSessionId) ?? null;

  const totals = useMemo(
    () => ({
      sessions: sessions.length,
      events: sessions.reduce((sum, session) => sum + session.total_events, 0),
      clicks: sessions.reduce((sum, session) => sum + session.clicks, 0),
      pages: new Set(sessions.flatMap((session) => session.page_urls)).size
    }),
    [sessions]
  );

  const heatmapBounds = useMemo(() => {
    const width = Math.max(
      1200,
      ...clicks.map((click) => click.document_width ?? click.viewport_width ?? click.click_x ?? 0)
    );
    const height = Math.max(
      800,
      ...clicks.map((click) => click.document_height ?? click.viewport_height ?? click.click_y ?? 0)
    );

    return { width, height };
  }, [clicks]);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const [healthData, sessionData, pageData] = await Promise.all([
        getHealth(),
        getSessions(),
        getPages()
      ]);

      setHealth(healthData);
      setSessions(sessionData);
      setPages(pageData);

      setSelectedSessionId((current) =>
        sessionData.some((session) => session.session_id === current) ? current : sessionData[0]?.session_id || ''
      );
      setSelectedPage((current) => (pageData.includes(current) ? current : pageData[0] || ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const intervalId = window.setInterval(loadDashboard, 6000);

    return () => window.clearInterval(intervalId);
  }, [loadDashboard]);

  useEffect(() => {
    if (!selectedSessionId) {
      setSessionEvents([]);
      return;
    }

    getSessionEvents(selectedSessionId)
      .then(setSessionEvents)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load session events.'));
  }, [selectedSessionId]);

  useEffect(() => {
    if (!selectedPage) {
      setClicks([]);
      return;
    }

    getClicks(selectedPage)
      .then(setClicks)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load click data.'));
  }, [selectedPage]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">CausalFunnel Assignment</span>
          <h1>User Analytics Dashboard</h1>
        </div>
        <div className="topbar-actions">
          <StatusPill health={health} />
          <button className="icon-button" type="button" onClick={loadDashboard} title="Refresh data">
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      <main>
        <section className="stats-grid" aria-label="Analytics summary">
          <StatTile label="Sessions" value={totals.sessions} icon={Activity} />
          <StatTile label="Events" value={totals.events} icon={BarChart3} />
          <StatTile label="Clicks" value={totals.clicks} icon={MousePointerClick} />
          <StatTile label="Pages" value={totals.pages} icon={Server} />
        </section>

        <nav className="view-tabs" aria-label="Dashboard views">
          <button className={view === 'sessions' ? 'active' : ''} type="button" onClick={() => setView('sessions')}>
            <Route size={17} />
            Sessions
          </button>
          <button className={view === 'heatmap' ? 'active' : ''} type="button" onClick={() => setView('heatmap')}>
            <Flame size={17} />
            Heatmap
          </button>
          <button className={view === 'demo' ? 'active' : ''} type="button" onClick={() => setView('demo')}>
            <ExternalLink size={17} />
            Demo
          </button>
        </nav>

        {error ? <div className="alert">{error}</div> : null}

        {view === 'sessions' ? (
          <section className="sessions-layout">
            <div className="panel">
              <div className="panel-heading">
                <h2>Sessions</h2>
                <span>{isLoading ? 'Loading' : `${sessions.length} total`}</span>
              </div>

              <div className="session-list">
                {sessions.length === 0 ? (
                  <div className="empty-state">No sessions recorded yet.</div>
                ) : (
                  sessions.map((session) => (
                    <button
                      className={`session-row ${selectedSessionId === session.session_id ? 'active' : ''}`}
                      key={session.session_id}
                      type="button"
                      onClick={() => setSelectedSessionId(session.session_id)}
                    >
                      <span>
                        <strong>{formatSessionId(session.session_id)}</strong>
                        <small>{formatDate(session.last_event_at)}</small>
                      </span>
                <span>
                  <strong>{session.total_events}</strong>
                  <small>
                    {session.page_views} views / {session.clicks} clicks
                  </small>
                </span>
              </button>
                  ))
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-heading">
                <h2>User Journey</h2>
                <span>{selectedSession ? `${selectedSession.total_events} events` : 'No session'}</span>
              </div>

              <div className="journey-list">
                {sessionEvents.length === 0 ? (
                  <div className="empty-state">Select a session with recorded events.</div>
                ) : (
                  sessionEvents.map((event) => (
                    <article className="journey-event" key={event._id}>
                      <div className={`event-marker ${event.event_type}`} />
                      <div>
                        <div className="event-title">
                          <strong>{event.event_type === 'page_view' ? 'Page view' : 'Click'}</strong>
                          <time>{formatDate(event.timestamp)}</time>
                        </div>
                        <p title={event.page_url}>{getPageLabel(event.page_url)}</p>
                        {event.event_type === 'click' ? (
                          <small>
                            x {event.click_x ?? '-'} / y {event.click_y ?? '-'}
                          </small>
                        ) : null}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        ) : null}

        {view === 'heatmap' ? (
          <section className="panel heatmap-panel">
            <div className="panel-heading">
              <h2>Click Heatmap</h2>
              <span>{clicks.length} clicks</span>
            </div>

            <div className="heatmap-toolbar">
              <label htmlFor="page-url">Page URL</label>
              <select id="page-url" value={selectedPage} onChange={(event) => setSelectedPage(event.target.value)}>
                {pages.length === 0 ? <option value="">No click pages</option> : null}
                {pages.map((page) => (
                  <option key={page} value={page}>
                    {page}
                  </option>
                ))}
              </select>
            </div>

            <div className="heatmap-frame" aria-label="Click heatmap">
              {clicks.length === 0 ? <div className="empty-state">No clicks for this page.</div> : null}
              {clicks.map((click) => {
                const x = click.click_x ?? 0;
                const y = click.click_y ?? 0;
                const left = Math.min(98, Math.max(2, (x / heatmapBounds.width) * 100));
                const top = Math.min(98, Math.max(2, (y / heatmapBounds.height) * 100));

                return (
                  <span
                    className="heat-dot"
                    key={click._id}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    title={`${formatSessionId(click.session_id)} x ${x} / y ${y} at ${formatDate(click.timestamp)}`}
                  />
                );
              })}
            </div>
          </section>
        ) : null}

        {view === 'demo' ? (
          <section className="demo-grid">
            <div className="panel">
              <div className="panel-heading">
                <h2>Tracked Demo Page</h2>
                <a className="link-button" href="/demo.html" target="_blank" rel="noreferrer">
                  <ExternalLink size={16} />
                  Open
                </a>
              </div>
              <iframe className="demo-frame" src="/demo.html" title="Tracked demo page" />
            </div>

            <div className="panel snippet-panel">
              <div className="panel-heading">
                <h2>Tracker Snippet</h2>
              </div>
              <pre>
                <code>{`<script src="http://localhost:4000/tracker.js" defer></script>`}</code>
              </pre>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
