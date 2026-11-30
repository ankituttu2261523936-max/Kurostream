'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../config/env');
const { getDb, getStorageMode } = require('../db/client');
const { hashIp, checkRateLimit } = require('../lib/security');
const { streamFileWithRanges, resolveUploadedFilePath } = require('../lib/media');
const {
  sendJson,
  sendError,
  readJsonBody,
  getSessionUser,
  requireAuth,
  getClientIp,
} = require('../lib/http');

async function handlePublicRoutes(req, res, urlObj) {
  const db = getDb();
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      service: 'kurostream',
      mode: getStorageMode(),
      port: config.port,
      timestamp: new Date().toISOString(),
    });
  }

  if (pathname === '/api/bootstrap' && method === 'GET') {
    const user = await getSessionUser(req);
    const data = await db.getHomepageData(user?.id || null);
    return sendJson(res, 200, { ...data, user, storage_mode: getStorageMode() });
  }

  if (pathname === '/api/anime' && method === 'GET') {
    const q = urlObj.searchParams.get('q') || '';
    const genre = urlObj.searchParams.get('genre') || '';
    const language = urlObj.searchParams.get('language') || '';
    const status = urlObj.searchParams.get('status') || '';
    const page = Number(urlObj.searchParams.get('page') || 1);
    const limit = Number(urlObj.searchParams.get('limit') || 24);
    const result = await db.listAnime({ q, genre, language, status, includeUnpublished: false, page, limit });
    return sendJson(res, 200, result);
  }

  if (pathname.startsWith('/api/anime/') && method === 'GET') {
    const slug = decodeURIComponent(pathname.slice('/api/anime/'.length)).split('/')[0];
    if (!slug) return sendError(res, 400, 'Missing anime slug.');
    const anime = await db.getAnimeBySlugOrId(slug, false);
    if (!anime) return sendError(res, 404, 'Anime series not found.');
    return sendJson(res, 200, { anime });
  }

  if (pathname.startsWith('/api/episodes/') && method === 'GET') {
    const epId = decodeURIComponent(pathname.slice('/api/episodes/'.length)).split('/')[0];
    const ep = await db.getEpisodeById(epId);
    if (!ep) return sendError(res, 404, 'Episode not found.');
    return sendJson(res, 200, { episode: ep });
  }

  if (pathname === '/api/live' && method === 'GET') {
    const streams = await db.listLiveStreams();
    return sendJson(res, 200, {
      active: streams.find((s) => s.status === 'live') || null,
      scheduled: streams.filter((s) => s.status === 'scheduled'),
      ended: streams.filter((s) => s.status === 'ended').slice(0, 6),
      all: streams,
    });
  }

  const hbMatch = /^\/api\/live\/([^/]+)\/heartbeat$/.exec(pathname);
  if (hbMatch && method === 'POST') {
    const body = await readJsonBody(req).catch(() => ({}));
    const sessionKey = String(body.session_key || hashIp(getClientIp(req))).slice(0, 64);
    const result = await db.recordLiveHeartbeat(hbMatch[1], sessionKey);
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/progress' && method === 'POST') {
    const user = await requireAuth(req, res);
    if (!user) return true;
    const body = await readJsonBody(req);
    if (!body.episode_id) return sendError(res, 400, 'episode_id is required.');
    const saved = await db.saveWatchProgress({
      userId: user.id,
      episodeId: body.episode_id,
      positionSeconds: Number(body.position_seconds || 0),
      durationSeconds: Number(body.duration_seconds || 1440),
      audioLanguage: ['hi', 'en', 'ja'].includes(body.audio_language) ? body.audio_language : 'hi',
      subtitleLanguage: ['off', 'hi', 'en', 'ja'].includes(body.subtitle_language) ? body.subtitle_language : 'en',
      completed: Boolean(body.completed),
    });
    if (!saved) return sendError(res, 404, 'Episode not found.');
    return sendJson(res, 200, { progress: saved });
  }

  if (pathname === '/api/analytics/view' && method === 'POST') {
    const ip = getClientIp(req);
    if (!checkRateLimit(`view:${ip}`, 60, 60 * 1000)) {
      return sendJson(res, 200, { ok: true, throttled: true });
    }
    const body = await readJsonBody(req);
    if (!body.episode_id) return sendError(res, 400, 'episode_id is required.');
    const user = await getSessionUser(req);
    const ok = await db.recordView({ episodeId: body.episode_id, userId: user?.id || null });
    if (!ok) return sendError(res, 404, 'Episode not found.');
    return sendJson(res, 200, { ok: true });
  }

  // Stream endpoint (resolves language track, supports local range streaming & signed Supabase URLs)
  if (pathname.startsWith('/api/stream/') && (method === 'GET' || method === 'HEAD')) {
    const epId = decodeURIComponent(pathname.slice('/api/stream/'.length)).split('/')[0];
    const lang = urlObj.searchParams.get('lang') || 'hi';
    const ep = await db.getEpisodeById(epId);
    if (!ep) return sendError(res, 404, 'Episode not found.');

    const langUrlMap = {
      hi: ep.hindi_audio_url,
      en: ep.english_audio_url,
      ja: ep.japanese_audio_url,
    };
    const chosenUrl = langUrlMap[lang] || ep.stream_url || ep.hls_url;
    if (!chosenUrl) {
      return sendError(res, 404, 'No uploaded MP4/HLS file configured for this demo episode.');
    }

    if (chosenUrl.startsWith('/api/uploads/')) {
      const absPath = resolveUploadedFilePath(chosenUrl);
      if (!absPath) return sendError(res, 403, 'Invalid media path.');
      streamFileWithRanges(req, res, absPath);
      return true;
    }

    if (chosenUrl.startsWith('/api/media/supabase/') && getStorageMode() === 'supabase') {
      const objectPath = chosenUrl.replace('/api/media/supabase/', '');
      const signed = await db.createSignedStorageUrl(objectPath, 3600);
      res.writeHead(302, { Location: signed });
      res.end();
      return true;
    }

    res.writeHead(302, { Location: chosenUrl });
    res.end();
    return true;
  }

  // Authorized Download endpoint
  if (pathname.startsWith('/api/download/') && method === 'GET') {
    const user = await requireAuth(req, res);
    if (!user) return true;

    const epId = decodeURIComponent(pathname.slice('/api/download/'.length)).split('/')[0];
    const ep = await db.getEpisodeById(epId);
    if (!ep) return sendError(res, 404, 'Episode not found.');

    if (!ep.rights_verified || !ep.download_enabled) {
      return sendError(
        res,
        403,
        'Download denied: Media distribution rights or download permission are not enabled for this episode.'
      );
    }

    await db.recordDownload({
      episodeId: ep.id,
      userId: user.id,
      ipHash: hashIp(getClientIp(req)),
    });

    const targetUrl = ep.download_url || ep.stream_url || ep.hindi_audio_url || ep.english_audio_url || ep.japanese_audio_url;
    if (targetUrl && targetUrl.startsWith('/api/uploads/')) {
      const absPath = resolveUploadedFilePath(targetUrl);
      if (absPath && fs.existsSync(absPath)) {
        const ext = path.extname(absPath) || '.mp4';
        const safeName = `${ep.anime_slug}-S${ep.season_number}E${ep.episode_number}${ext}`;
        streamFileWithRanges(req, res, absPath, {
          'Content-Disposition': `attachment; filename="${safeName}"`,
        });
        return true;
      }
    }

    if (targetUrl && targetUrl.startsWith('/api/media/supabase/') && getStorageMode() === 'supabase') {
      const objectPath = targetUrl.replace('/api/media/supabase/', '');
      const signed = await db.createSignedStorageUrl(objectPath, 900);
      res.writeHead(302, { Location: signed });
      res.end();
      return true;
    }

    if (targetUrl && (targetUrl.startsWith('http://') || targetUrl.startsWith('https://'))) {
      res.writeHead(302, { Location: targetUrl });
      res.end();
      return true;
    }

    // Authorized Demo Mode fallback: serve verified WebVTT subtitle & license packet when no video binary is attached
    const subPath = path.join(config.publicDir, 'media', 'subtitles', 'demo-hi.vtt');
    const subContent = fs.existsSync(subPath) ? fs.readFileSync(subPath, 'utf8') : 'WEBVTT\n';
    const packet = [
      subContent.trim(),
      '',
      `NOTE Authorized KuroStream Demo Download`,
      `NOTE Series: ${ep.anime_title} (S${ep.season_number}E${ep.episode_number}: ${ep.title})`,
      `NOTE Downloaded by: ${user.email}`,
      `NOTE Rights Verified: ${ep.rights_verified} | Upload a real MP4 in Admin Dashboard to download video binary.`,
    ].join('\n');
    const filename = `${ep.anime_slug}-S${ep.season_number}E${ep.episode_number}-authorized-subtitles.vtt`;
    res.writeHead(200, {
      'Content-Type': 'text/vtt; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': Buffer.byteLength(packet, 'utf8'),
    });
    res.end(packet);
    return true;
  }

  // Serve local uploaded media securely with Range support
  if (pathname.startsWith('/api/uploads/') && (method === 'GET' || method === 'HEAD')) {
    const absPath = resolveUploadedFilePath(pathname);
    if (!absPath) return sendError(res, 403, 'Forbidden path.');
    streamFileWithRanges(req, res, absPath);
    return true;
  }

  return false;
}

module.exports = { handlePublicRoutes };
