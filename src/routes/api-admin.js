'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { getDb, getStorageMode } = require('../db/client');
const {
  validateAnimeInput,
  validateSeasonInput,
  validateEpisodeInput,
  validateBannerInput,
  validateLiveStreamInput,
} = require('../lib/validators');
const { parseMultipartBody, saveUploadedFileLocal, getMimeType } = require('../lib/media');
const { checkRateLimit } = require('../lib/security');
const { sendJson, sendError, readJsonBody, requireAdmin, getClientIp } = require('../lib/http');

async function handleAdminRoutes(req, res, urlObj) {
  const pathname = urlObj.pathname;
  if (!pathname.startsWith('/api/admin')) return false;

  const adminUser = await requireAdmin(req, res);
  if (!adminUser) return true;

  const db = getDb();
  const method = req.method.toUpperCase();

  // Overview / Bootstrap for Admin Dashboard
  if (pathname === '/api/admin/overview' && method === 'GET') {
    const [analytics, catalog, banners, liveStreams, settings] = await Promise.all([
      db.getAdminAnalytics(),
      db.listAnime({ includeUnpublished: true, limit: 100 }),
      db.listBanners(true),
      db.listLiveStreams(),
      db.getSiteSettings(),
    ]);
    return sendJson(res, 200, {
      analytics,
      anime: catalog.items,
      banners,
      live_streams: liveStreams,
      settings,
      storage_mode: getStorageMode(),
    });
  }

  // Site settings
  if (pathname === '/api/admin/settings' && method === 'PATCH') {
    const body = await readJsonBody(req);
    const updated = await db.updateSiteSettings(body);
    return sendJson(res, 200, { settings: updated });
  }

  // Anime CRUD
  if (pathname === '/api/admin/anime' && method === 'GET') {
    const catalog = await db.listAnime({ includeUnpublished: true, limit: 100 });
    return sendJson(res, 200, catalog);
  }

  if (pathname === '/api/admin/anime' && method === 'POST') {
    const body = await readJsonBody(req);
    const { data, error } = validateAnimeInput(body, false);
    if (error) return sendError(res, 400, error);
    const created = await db.createAnime(data);
    return sendJson(res, 201, { anime: created });
  }

  const animeMatch = /^\/api\/admin\/anime\/([^/]+)$/.exec(pathname);
  if (animeMatch) {
    const id = decodeURIComponent(animeMatch[1]);
    if (method === 'GET') {
      const item = await db.getAnimeBySlugOrId(id, true);
      if (!item) return sendError(res, 404, 'Anime not found.');
      return sendJson(res, 200, { anime: item });
    }
    if (method === 'PATCH' || method === 'PUT') {
      const existing = await db.getAnimeBySlugOrId(id, true);
      if (!existing) return sendError(res, 404, 'Anime not found.');
      const body = await readJsonBody(req);
      const { data, error } = validateAnimeInput({ ...existing, ...body }, true);
      if (error) return sendError(res, 400, error);
      const updated = await db.updateAnime(existing.id, data);
      return sendJson(res, 200, { anime: updated });
    }
    if (method === 'DELETE') {
      const ok = await db.deleteAnime(id);
      if (!ok) return sendError(res, 404, 'Anime not found.');
      return sendJson(res, 200, { ok: true });
    }
  }

  // Seasons CRUD
  if (pathname === '/api/admin/seasons' && method === 'POST') {
    const body = await readJsonBody(req);
    const { data, error } = validateSeasonInput(body);
    if (error) return sendError(res, 400, error);
    try {
      const created = await db.createSeason(data);
      return sendJson(res, 201, { season: created });
    } catch (err) {
      return sendError(res, 400, err.message || 'Could not create season.');
    }
  }

  const seasonMatch = /^\/api\/admin\/seasons\/([^/]+)$/.exec(pathname);
  if (seasonMatch) {
    const id = decodeURIComponent(seasonMatch[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = await db.updateSeason(id, body);
      if (!updated) return sendError(res, 404, 'Season not found.');
      return sendJson(res, 200, { season: updated });
    }
    if (method === 'DELETE') {
      const ok = await db.deleteSeason(id);
      if (!ok) return sendError(res, 404, 'Season not found.');
      return sendJson(res, 200, { ok: true });
    }
  }

  // Episodes CRUD
  if (pathname === '/api/admin/episodes' && method === 'POST') {
    const body = await readJsonBody(req);
    const { data, error } = validateEpisodeInput(body);
    if (error) return sendError(res, 400, error);
    try {
      const created = await db.createEpisode(data);
      return sendJson(res, 201, { episode: created });
    } catch (err) {
      return sendError(res, 400, err.message || 'Could not create episode.');
    }
  }

  const episodeMatch = /^\/api\/admin\/episodes\/([^/]+)$/.exec(pathname);
  if (episodeMatch) {
    const id = decodeURIComponent(episodeMatch[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const existing = await db.getEpisodeById(id);
      if (!existing) return sendError(res, 404, 'Episode not found.');
      const body = await readJsonBody(req);
      const { data, error } = validateEpisodeInput({ ...existing, ...body });
      if (error) return sendError(res, 400, error);
      const updated = await db.updateEpisode(id, data);
      return sendJson(res, 200, { episode: updated });
    }
    if (method === 'DELETE') {
      const ok = await db.deleteEpisode(id);
      if (!ok) return sendError(res, 404, 'Episode not found.');
      return sendJson(res, 200, { ok: true });
    }
  }

  // Hero Banners CRUD
  if (pathname === '/api/admin/banners' && method === 'POST') {
    const body = await readJsonBody(req);
    const { data, error } = validateBannerInput(body);
    if (error) return sendError(res, 400, error);
    const created = await db.createBanner(data);
    return sendJson(res, 201, { banner: created });
  }

  const bannerMatch = /^\/api\/admin\/banners\/([^/]+)$/.exec(pathname);
  if (bannerMatch) {
    const id = decodeURIComponent(bannerMatch[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = await db.updateBanner(id, body);
      if (!updated) return sendError(res, 404, 'Banner not found.');
      return sendJson(res, 200, { banner: updated });
    }
    if (method === 'DELETE') {
      const ok = await db.deleteBanner(id);
      if (!ok) return sendError(res, 404, 'Banner not found.');
      return sendJson(res, 200, { ok: true });
    }
  }

  // Live Streams CRUD + Start/End/Schedule actions
  if (pathname === '/api/admin/live' && method === 'POST') {
    const body = await readJsonBody(req);
    const { data, error } = validateLiveStreamInput(body);
    if (error) return sendError(res, 400, error);
    const created = await db.createLiveStream(data);
    return sendJson(res, 201, { live_stream: created });
  }

  const liveStatusMatch = /^\/api\/admin\/live\/([^/]+)\/status$/.exec(pathname);
  if (liveStatusMatch && method === 'POST') {
    const id = decodeURIComponent(liveStatusMatch[1]);
    const body = await readJsonBody(req);
    if (!['scheduled', 'live', 'ended'].includes(body.status)) {
      return sendError(res, 400, 'status must be scheduled, live, or ended.');
    }
    const result = await db.setLiveStatus(id, body.status);
    if (!result) return sendError(res, 404, 'Live stream not found.');
    if (result.error) return sendError(res, 400, result.error);
    return sendJson(res, 200, { live_stream: result });
  }

  const liveMatch = /^\/api\/admin\/live\/([^/]+)$/.exec(pathname);
  if (liveMatch) {
    const id = decodeURIComponent(liveMatch[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const existing = await db.getLiveStreamById(id);
      if (!existing) return sendError(res, 404, 'Live stream not found.');
      const body = await readJsonBody(req);
      const { data, error } = validateLiveStreamInput({ ...existing, ...body });
      if (error) return sendError(res, 400, error);
      const updated = await db.updateLiveStream(id, data);
      return sendJson(res, 200, { live_stream: updated });
    }
    if (method === 'DELETE') {
      const ok = await db.deleteLiveStream(id);
      if (!ok) return sendError(res, 404, 'Live stream not found.');
      return sendJson(res, 200, { ok: true });
    }
  }

  // Media Upload (MP4, WebM, M3U8, VTT, Poster/Banner Images)
  if (pathname === '/api/admin/upload' && method === 'POST') {
    const ip = getClientIp(req);
    if (!checkRateLimit(`upload:${ip}`, 30, 60 * 1000)) {
      return sendError(res, 429, 'Too many upload requests.');
    }
    const { fields, files } = await parseMultipartBody(req);
    if (!files.length) {
      return sendError(res, 400, 'No file attached in multipart upload.');
    }
    const file = files[0];
    const category = fields.category || 'general';

    if (getStorageMode() === 'supabase' && typeof db.uploadToStorage === 'function') {
      const ext = path.extname(file.originalName || '').toLowerCase();
      const safeCat = String(category).replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'general';
      const objectPath = `${safeCat}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const url = await db.uploadToStorage(objectPath, file.buffer, getMimeType(file.originalName));
      return sendJson(res, 201, { url, size: file.buffer.length, storage: 'supabase' });
    }

    const saved = saveUploadedFileLocal(file, category);
    return sendJson(res, 201, { ...saved, storage: 'local' });
  }

  return sendError(res, 404, 'Admin endpoint not found.');
}

module.exports = { handleAdminRoutes };
