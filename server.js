require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/causalfunnel_analytics';
const CORS_ORIGIN = process.env.CORS_ORIGIN || true;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DIST_DIR = path.join(__dirname, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const EVENT_TYPES = new Set(['page_view', 'click']);

mongoose.set('strictQuery', true);

app.disable('x-powered-by');
app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN }));
app.use(express.json({ limit: '64kb' }));
app.use(express.static(PUBLIC_DIR));

const eventSchema = new mongoose.Schema(
  {
    session_id: { type: String, required: true, index: true },
    event_type: { type: String, enum: ['page_view', 'click'], required: true, index: true },
    page_url: { type: String, required: true, index: true },
    timestamp: { type: Date, required: true, index: true },
    click_x: { type: Number, default: null },
    click_y: { type: Number, default: null },
    viewport_width: { type: Number, default: null },
    viewport_height: { type: Number, default: null },
    document_width: { type: Number, default: null },
    document_height: { type: Number, default: null },
    scroll_x: { type: Number, default: null },
    scroll_y: { type: Number, default: null },
    user_agent: { type: String, default: null },
    created_at: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

eventSchema.index({ session_id: 1, timestamp: 1 });
eventSchema.index({ page_url: 1, event_type: 1, timestamp: 1 });

const Event = mongoose.model('Event', eventSchema);

function requiredString(value, fieldName) {
  const normalized = typeof value === 'string' ? value.trim() : '';

  if (!normalized) {
    throw new Error(`${fieldName} is required`);
  }

  return normalized;
}

function optionalNumber(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeEventPayload(payload, userAgent) {
  const eventType = requiredString(payload.event_type, 'event_type');

  if (!EVENT_TYPES.has(eventType)) {
    throw new Error('event_type must be page_view or click');
  }

  const timestamp = payload.timestamp ? new Date(payload.timestamp) : new Date();

  if (Number.isNaN(timestamp.getTime())) {
    throw new Error('timestamp must be a valid date');
  }

  const clickX = optionalNumber(payload.click_x);
  const clickY = optionalNumber(payload.click_y);

  if (eventType === 'click' && (clickX === null || clickY === null)) {
    throw new Error('click events require numeric click_x and click_y');
  }

  return {
    session_id: requiredString(payload.session_id, 'session_id'),
    event_type: eventType,
    page_url: requiredString(payload.page_url, 'page_url'),
    timestamp,
    click_x: eventType === 'click' ? clickX : null,
    click_y: eventType === 'click' ? clickY : null,
    viewport_width: optionalNumber(payload.viewport_width),
    viewport_height: optionalNumber(payload.viewport_height),
    document_width: optionalNumber(payload.document_width),
    document_height: optionalNumber(payload.document_height),
    scroll_x: optionalNumber(payload.scroll_x),
    scroll_y: optionalNumber(payload.scroll_y),
    user_agent: userAgent || null
  };
}

app.get('/health', async (_req, res) => {
  const state = mongoose.connection.readyState;
  res.json({
    ok: true,
    database: state === 1 ? 'connected' : 'disconnected'
  });
});

app.post('/api/events', async (req, res) => {
  try {
    const event = await Event.create(normalizeEventPayload(req.body || {}, req.get('user-agent')));

    res.status(201).json({ id: event._id, message: 'Event stored' });
  } catch (error) {
    res.status(400).json({ message: 'Failed to store event', error: error.message });
  }
});

app.get('/api/sessions', async (_req, res) => {
  try {
    const sessions = await Event.aggregate([
      {
        $group: {
          _id: '$session_id',
          total_events: { $sum: 1 },
          page_views: {
            $sum: {
              $cond: [{ $eq: ['$event_type', 'page_view'] }, 1, 0]
            }
          },
          clicks: {
            $sum: {
              $cond: [{ $eq: ['$event_type', 'click'] }, 1, 0]
            }
          },
          first_event_at: { $min: '$timestamp' },
          last_event_at: { $max: '$timestamp' },
          page_urls: { $addToSet: '$page_url' }
        }
      },
      {
        $project: {
          _id: 0,
          session_id: '$_id',
          total_events: 1,
          page_views: 1,
          clicks: 1,
          first_event_at: 1,
          last_event_at: 1,
          page_urls: 1
        }
      },
      { $sort: { last_event_at: -1 } }
    ]);

    res.json(sessions);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch sessions', error: error.message });
  }
});

app.get('/api/sessions/:sessionId/events', async (req, res) => {
  try {
    const events = await Event.find({ session_id: req.params.sessionId })
      .sort({ timestamp: 1 })
      .lean();

    res.json(events);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch session events', error: error.message });
  }
});

app.get('/api/clicks', async (req, res) => {
  try {
    const { pageUrl } = req.query;
    const filter = { event_type: 'click' };
    const limit = Math.min(Number(req.query.limit) || 1000, 5000);

    if (pageUrl) {
      filter.page_url = pageUrl;
    }

    const clicks = await Event.find(filter)
      .sort({ timestamp: 1 })
      .limit(limit)
      .lean();

    res.json(clicks);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch clicks', error: error.message });
  }
});

app.get('/api/pages', async (_req, res) => {
  try {
    const pages = await Event.distinct('page_url', { event_type: 'click' });
    res.json(pages.sort());
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch pages', error: error.message });
  }
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
}

app.get('/', (_req, res) => {
  if (fs.existsSync(DIST_INDEX)) {
    res.sendFile(DIST_INDEX);
    return;
  }

  res
    .status(200)
    .type('html')
    .send(
      '<!doctype html><html><body><h1>CausalFunnel Analytics API</h1><p>Run npm run dev for the React TypeScript dashboard, or npm run build before npm start to serve it from Node.</p></body></html>'
    );
});

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    const server = app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Stop the process using it or set a different PORT in .env.`);
      } else {
        console.error('Failed to start application:', error.message);
      }

      process.exit(1);
    });
  } catch (error) {
    console.error('Failed to start application:', error.message);
    process.exit(1);
  }
}

start();
