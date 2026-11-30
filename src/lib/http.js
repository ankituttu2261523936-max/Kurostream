'use strict';

const { parseCookies, verifySessionToken } = require('./security');
const { getDb } = require('../db/client');

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, statusCode, message, details = null) {
  const payload = { error: message };
  if (details) payload.details = details;
  sendJson(res, statusCode, payload);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Request payload too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', reject);
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });
  });
}

async function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.ks_session;
  if (!token) return null;
  const decoded = verifySessionToken(token);
  if (!decoded || !decoded.sub) return null;
  const db = getDb();
  const user = await db.getUserById(decoded.sub);
  return user || null;
}

async function requireAuth(req, res) {
  const user = await getSessionUser(req);
  if (!user) {
    sendError(res, 401, 'Authentication required. Please sign in.');
    return null;
  }
  return user;
}

async function requireAdmin(req, res) {
  const user = await requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    sendError(res, 403, 'Forbidden: Admin access required.');
    return null;
  }
  return user;
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

module.exports = {
  sendJson,
  sendError,
  readJsonBody,
  getSessionUser,
  requireAuth,
  requireAdmin,
  getClientIp,
};
