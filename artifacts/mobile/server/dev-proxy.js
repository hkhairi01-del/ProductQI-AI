/**
 * Development reverse proxy for Expo on Replit.
 *
 * Runs on $PORT (the port the Replit proxy routes to for the Expo domain).
 * Routes:
 *   /api/*  → API server at localhost:$API_PORT (default 8080)
 *   /*      → Expo Metro bundler at localhost:$EXPO_PORT (default 19000)
 *
 * This makes all fetch() calls from the Expo web app same-origin so there
 * are no CORS / CORP / mTLS cross-subdomain issues.
 *
 * WebSocket upgrades are forwarded so Metro hot-reload continues to work.
 *
 * Zero external dependencies — Node.js built-ins only.
 */

'use strict';

const http = require('http');
const net = require('net');

const PORT = parseInt(process.env.PORT || '18115', 10);
const EXPO_PORT = parseInt(process.env.EXPO_PORT || '19000', 10);
const API_PORT = parseInt(process.env.API_PORT || '8080', 10);

function targetPort(url) {
  return url.startsWith('/api/') || url === '/api' ? API_PORT : EXPO_PORT;
}

// ─── HTTP ──────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  const port = targetPort(req.url || '/');

  // When forwarding to Metro, strip browser-supplied Origin/Referer headers.
  // Expo CLI's CorsMiddleware rejects any origin that isn't localhost, so we
  // must remove these before the request reaches Metro at port 19000.
  const forwardHeaders = { ...req.headers, host: `localhost:${port}` };
  if (port === EXPO_PORT) {
    delete forwardHeaders['origin'];
    delete forwardHeaders['referer'];
  }

  const options = {
    hostname: 'localhost',
    port,
    path: req.url,
    method: req.method,
    headers: forwardHeaders,
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    const code = err.code;
    // Metro takes time to start up; don't flood console during startup
    if (code !== 'ECONNREFUSED') {
      console.error(`[dev-proxy] HTTP proxy error (port ${port}):`, err.message);
    }
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain' });
    }
    res.end('Bad Gateway');
  });

  req.pipe(proxyReq, { end: true });
});

// ─── WebSocket (Metro hot-reload + Expo DevTools) ─────────────────────────────
server.on('upgrade', (req, socket, head) => {
  const port = targetPort(req.url || '/');

  const target = net.connect(port, 'localhost', () => {
    // Reconstruct the raw HTTP upgrade handshake
    const headers = Object.entries(req.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n');
    target.write(
      `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers}\r\n\r\n`,
    );
    if (head && head.length) target.write(head);
    socket.pipe(target);
    target.pipe(socket);
  });

  target.on('error', () => socket.destroy());
  socket.on('error', () => target.destroy());
  socket.on('close', () => target.destroy());
  target.on('close', () => socket.destroy());
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[dev-proxy] Listening on port ${PORT}`);
  console.log(`[dev-proxy]   /api/* → API server (localhost:${API_PORT})`);
  console.log(`[dev-proxy]   /*     → Expo Metro  (localhost:${EXPO_PORT})`);
});
