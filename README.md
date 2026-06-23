# CausalFunnel User Analytics Assignment

A small full-stack analytics application that records user behavior from an embeddable JavaScript tracker and displays sessions and click activity in a React TypeScript dashboard.

## Tech Stack

- Frontend: React 18, TypeScript, Vite, lucide-react
- Backend: Node.js, Express
- Database: MongoDB with Mongoose
- Tracker/demo: Static JavaScript and HTML served by the Node backend

## Features

- Embeddable `public/tracker.js` script
- Tracks `page_view` and `click` events
- Stores `session_id`, `event_type`, `page_url`, `timestamp`, and click coordinates
- Stores viewport, document, and scroll metadata for better heatmap scaling
- MongoDB-backed APIs for event ingestion, session summaries, session journeys, page URLs, and click data
- React TypeScript dashboard with sessions view, ordered user journey, heatmap view, and tracked demo page

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment file:

   ```bash
   cp .env.example .env
   ```

3. Start MongoDB locally, or update `MONGODB_URI` in `.env`.

4. Run the app in development:

   ```bash
   npm run dev
   ```

5. Open the dashboard:

   - React dashboard: `http://localhost:5173`
   - Backend health: `http://localhost:4000/health`
   - Tracked demo page: `http://localhost:5173/demo.html`

## Production Preview

Build the React TypeScript frontend and serve it from the Node backend:

```bash
npm run preview
```

Then open `http://localhost:4000`.

## API Endpoints

- `POST /api/events` receives analytics events.
- `GET /api/sessions` returns sessions with total event, page-view, and click counts.
- `GET /api/sessions/:sessionId/events` returns ordered events for one session.
- `GET /api/pages` returns page URLs that have click data.
- `GET /api/clicks?pageUrl=<url>` returns click events for a page.
- `GET /health` returns API and MongoDB connection status.

## Tracker Snippet

Add the tracker to any page served from the backend:

```html
<script src="http://localhost:4000/tracker.js" defer></script>
```

When the script is served from a different host than the API, set `window.CF_ANALYTICS_API` before loading the tracker:

```html
<script>
  window.CF_ANALYTICS_API = 'http://localhost:4000/api/events';
</script>
<script src="http://localhost:4000/tracker.js" defer></script>
```

## Assumptions and Trade-offs

- Session IDs are stored in `localStorage` with a cookie fallback.
- The heatmap is a lightweight dot-based visualization rather than a density-rendered canvas.
- Click coordinates are stored as document-relative `pageX/pageY` values.
- The development dashboard runs on Vite at port `5173`; the API runs on port `4000`.
