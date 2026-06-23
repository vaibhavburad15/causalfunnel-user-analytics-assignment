(function () {
  const STORAGE_KEY = 'cf_session_id';
  const COOKIE_KEY = 'cf_session_id';
  const API_URL = window.CF_ANALYTICS_API || `${getScriptOrigin()}/api/events`;

  function getScriptOrigin() {
    try {
      const script = document.currentScript;
      return script && script.src ? new URL(script.src, window.location.href).origin : window.location.origin;
    } catch {
      return window.location.origin;
    }
  }

  function readCookie(name) {
    const value = document.cookie
      .split('; ')
      .find((part) => part.startsWith(`${name}=`));

    return value ? decodeURIComponent(value.split('=').slice(1).join('=')) : '';
  }

  function writeCookie(name, value) {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
  }

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `session_${window.crypto.randomUUID()}`;
    }

    return `session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function getSessionId() {
    let sessionId = '';

    try {
      sessionId = window.localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      sessionId = '';
    }

    if (!sessionId) {
      sessionId = readCookie(COOKIE_KEY);
    }

    if (!sessionId) {
      sessionId = createSessionId();
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, sessionId);
    } catch {
      writeCookie(COOKIE_KEY, sessionId);
    }

    return sessionId;
  }

  function sendEvent(eventPayload) {
    const body = JSON.stringify(eventPayload);

    if (navigator.sendBeacon) {
      const queued = navigator.sendBeacon(API_URL, new Blob([body], { type: 'application/json' }));

      if (queued) {
        return;
      }
    }

    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: body.length < 60000
    }).catch((error) => {
      console.error('Tracking request failed:', error);
    });
  }

  const sessionId = getSessionId();

  function pageMetrics() {
    const doc = document.documentElement;
    const body = document.body || doc;

    return {
      viewport_width: window.innerWidth,
      viewport_height: window.innerHeight,
      document_width: Math.max(body.scrollWidth, doc.scrollWidth, body.offsetWidth, doc.offsetWidth),
      document_height: Math.max(body.scrollHeight, doc.scrollHeight, body.offsetHeight, doc.offsetHeight),
      scroll_x: window.scrollX || window.pageXOffset || 0,
      scroll_y: window.scrollY || window.pageYOffset || 0
    };
  }

  function baseEvent(eventType) {
    return {
      session_id: sessionId,
      event_type: eventType,
      page_url: window.location.href,
      timestamp: new Date().toISOString(),
      ...pageMetrics()
    };
  }

  let pageViewSent = false;

  function trackPageView() {
    if (pageViewSent) {
      return;
    }

    pageViewSent = true;
    sendEvent(baseEvent('page_view'));
  }

  if (document.readyState === 'complete') {
    window.setTimeout(trackPageView, 0);
  } else {
    window.addEventListener('load', trackPageView, { once: true });
  }

  document.addEventListener('click', function (event) {
    sendEvent({
      ...baseEvent('click'),
      click_x: event.pageX,
      click_y: event.pageY
    });
  });
})();
