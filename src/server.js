'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const config = require('./config/env');
const { getDb } = require('./db/client');
const { seedIfNeeded } = require('./db/seed');
const { isSameOriginWrite, safeResolveWithin } = require('./lib/security');
const { streamFileWithRanges } = require('./lib/media');
const { buildSeoMeta, injectSeoIntoHtml, generateSitemapXml, generateRobotsTxt } = require('./lib/seo');
const { sendError } = require('./lib/http');
const { handleAuthRoutes } = require('./routes/api-auth');
const { handlePublicRoutes } = require('./routes/api-public');
const { handleAdminRoutes } = require('./routes/api-admin');

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; media-src 'self' https: blob:; frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self' https:;"
  );
}

function createAppServer() {
  const indexTemplatePath = path.join(config.publicDir, 'index.html');

  return http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(res);
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = urlObj.pathname;

      if (!isSameOriginWrite(req)) {
        return sendError(res, 403, 'Cross-origin write rejected.');
      }

      if (pathname === '/sitemap.xml') {
        const xml = await generateSitemapXml(getDb());
        res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
        res.end(xml);
        return;
      }

      if (pathname === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(generateRobotsTxt());
        return;
      }

      if (pathname.startsWith('/api/')) {
        if (await handleAuthRoutes(req, res, pathname)) return;
        if (await handlePublicRoutes(req, res, urlObj)) return;
        if (await handleAdminRoutes(req, res, urlObj)) return;
        return sendError(res, 404, 'API endpoint not found.');
      }

      // Serve static files from public/ when extension exists or path resolves to file
      if (pathname !== '/') {
        const resolved = safeResolveWithin(config.publicDir, pathname);
        if (resolved && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          streamFileWithRanges(req, res, resolved, {
            'Cache-Control': pathname.startsWith('/media/') ? 'public, max-age=3600' : 'no-cache',
          });
          return;
        }
      }

      // SPA / SSR HTML Entrypoint
      if (!fs.existsSync(indexTemplatePath)) {
        res.writeHead(503, { 'Content-Type': 'text/plain' });
        res.end('Frontend index.html is being built.');
        return;
      }

      const template = fs.readFileSync(indexTemplatePath, 'utf8');
      const meta = await buildSeoMeta(pathname, getDb());
      const html = injectSeoIntoHtml(template, meta);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
    } catch (err) {
      console.error('[Server Error]', err);
      if (!res.headersSent) {
        sendError(res, 500, 'Internal server error.');
      } else {
        res.end();
      }
    }
  });
}

async function startServer(port = config.port, host = config.host) {
  await seedIfNeeded(getDb());
  const server = createAppServer();
  await new Promise((resolve) => server.listen(port, host, resolve));
  console.log(`KuroStream server listening on http://localhost:${port} (host: ${host})`);
  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start KuroStream server:', err);
    process.exit(1);
  });
}

module.exports = { createAppServer, startServer };
