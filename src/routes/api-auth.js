'use strict';

const config = require('../config/env');
const { getDb, getStorageMode } = require('../db/client');
const {
  signSessionToken,
  buildSessionCookie,
  clearSessionCookie,
  checkRateLimit,
} = require('../lib/security');
const { sendJson, sendError, readJsonBody, getSessionUser, getClientIp } = require('../lib/http');

async function handleAuthRoutes(req, res, pathname) {
  const db = getDb();
  const method = req.method.toUpperCase();

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = await getSessionUser(req);
    return sendJson(res, 200, {
      user,
      mode: getStorageMode(),
      demo_mode: config.demoMode,
      demo_hint: config.demoMode
        ? {
            admin_email: config.demoAccounts.adminEmail,
            user_email: config.demoAccounts.userEmail,
          }
        : null,
    });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const ip = getClientIp(req);
    if (!checkRateLimit(`login:${ip}`, 25, 60 * 1000)) {
      return sendError(res, 429, 'Too many login attempts. Please wait a minute.');
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required.');
    }
    const result = await db.authenticateUser({ email, password });
    if (result.error) {
      return sendError(res, 401, result.error);
    }
    const token = signSessionToken({ sub: result.user.id, role: result.user.role });
    const isHttps = req.headers['x-forwarded-proto'] === 'https';
    return sendJson(
      res,
      200,
      { user: result.user },
      { 'Set-Cookie': buildSessionCookie(token, isHttps) }
    );
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const ip = getClientIp(req);
    if (!checkRateLimit(`register:${ip}`, 15, 60 * 1000)) {
      return sendError(res, 429, 'Too many registration requests.');
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const displayName = String(body.display_name || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, 400, 'Please enter a valid email address.');
    }
    if (password.length < 8) {
      return sendError(res, 400, 'Password must be at least 8 characters.');
    }
    // Always register viewer role via public signup; admin promotion is server/DB controlled
    const result = await db.registerUser({ email, password, displayName, role: 'viewer' });
    if (result.error) {
      return sendError(res, 409, result.error);
    }
    const token = signSessionToken({ sub: result.user.id, role: result.user.role });
    const isHttps = req.headers['x-forwarded-proto'] === 'https';
    return sendJson(
      res,
      201,
      { user: result.user },
      { 'Set-Cookie': buildSessionCookie(token, isHttps) }
    );
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': clearSessionCookie() }
    );
  }

  return false;
}

module.exports = { handleAuthRoutes };
