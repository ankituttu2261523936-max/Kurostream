'use strict';

const { sanitizeUrl } = require('./security');

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function toBool(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return fallback;
}

function toInt(value, fallback, min = -Infinity, max = Infinity) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.trunc(n);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}

function extractYoutubeVideoId(input) {
  const str = String(input || '').trim();
  if (!str) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(str)) return str;
  try {
    const u = new URL(str);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (u.hostname.includes('youtube.com') || u.hostname.includes('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return '';
  }
  return '';
}

function validateAnimeInput(body, isUpdate = false) {
  const title = String(body.title ?? '').trim();
  if (!isUpdate && title.length < 2) {
    return { error: 'Anime title must be at least 2 characters.' };
  }
  if (body.title !== undefined && title.length < 2) {
    return { error: 'Anime title must be at least 2 characters.' };
  }

  const slug = body.slug ? slugify(body.slug) : slugify(title);
  if (!isUpdate && !slug) {
    return { error: 'Valid slug or title is required.' };
  }

  const status = body.status || 'airing';
  if (!['airing', 'completed', 'upcoming'].includes(status)) {
    return { error: 'Status must be airing, completed, or upcoming.' };
  }

  const posterUrl = sanitizeUrl(body.poster_url ?? '/media/posters/crimson-blade.svg');
  const bannerUrl = sanitizeUrl(body.banner_url ?? '/media/banners/crimson-blade-banner.svg');
  if (posterUrl === null || bannerUrl === null) {
    return { error: 'Invalid poster or banner URL.' };
  }

  let genres = [];
  if (Array.isArray(body.genres)) {
    genres = body.genres.map((g) => String(g).trim()).filter(Boolean).slice(0, 8);
  } else if (typeof body.genres === 'string') {
    genres = body.genres.split(',').map((g) => g.trim()).filter(Boolean).slice(0, 8);
  }

  const ratingNum = Number(body.rating ?? 8.5);
  const rating = Number.isFinite(ratingNum) ? Math.min(10, Math.max(0, Number(ratingNum.toFixed(1)))) : 8.5;

  return {
    data: {
      title,
      slug,
      alt_title: String(body.alt_title ?? '').trim(),
      synopsis: String(body.synopsis ?? '').trim() || 'Authorized original anime streaming series on KuroStream.',
      genres,
      studio: String(body.studio ?? '').trim() || 'KuroStream Studios',
      release_year: toInt(body.release_year, 2026, 1970, 2100),
      rating,
      status,
      poster_url: posterUrl || '/media/posters/crimson-blade.svg',
      banner_url: bannerUrl || '/media/banners/crimson-blade-banner.svg',
      has_hindi_dub: toBool(body.has_hindi_dub, false),
      has_english_dub: toBool(body.has_english_dub, true),
      has_japanese_audio: toBool(body.has_japanese_audio, true),
      is_trending: toBool(body.is_trending, false),
      trending_order: toInt(body.trending_order, 100, 1, 9999),
      is_popular: toBool(body.is_popular, false),
      popular_order: toInt(body.popular_order, 100, 1, 9999),
      is_published: toBool(body.is_published, true),
      rights_owner: String(body.rights_owner ?? '').trim(),
      license_note: String(body.license_note ?? '').trim(),
    },
  };
}

function validateSeasonInput(body) {
  const animeId = String(body.anime_id ?? '').trim();
  if (!animeId) return { error: 'anime_id is required.' };
  const seasonNumber = toInt(body.season_number, 0, 1, 99);
  if (!seasonNumber) return { error: 'season_number must be between 1 and 99.' };
  const title = String(body.title ?? '').trim() || `Season ${seasonNumber}`;
  return {
    data: {
      anime_id: animeId,
      season_number: seasonNumber,
      title,
      synopsis: String(body.synopsis ?? '').trim(),
      release_year: toInt(body.release_year, 2026, 1970, 2100),
    },
  };
}

function validateEpisodeInput(body) {
  const animeId = String(body.anime_id ?? '').trim();
  const seasonId = String(body.season_id ?? '').trim();
  if (!animeId || !seasonId) {
    return { error: 'anime_id and season_id are required.' };
  }
  const episodeNumber = toInt(body.episode_number, 0, 1, 9999);
  if (!episodeNumber) {
    return { error: 'episode_number must be a positive integer.' };
  }
  const title = String(body.title ?? '').trim();
  if (title.length < 2) {
    return { error: 'Episode title must be at least 2 characters.' };
  }
  const streamType = body.stream_type || 'mp4';
  if (!['mp4', 'hls', 'demo'].includes(streamType)) {
    return { error: 'stream_type must be mp4, hls, or demo.' };
  }
  const releaseStatus = body.release_status || 'released';
  if (!['released', 'upcoming'].includes(releaseStatus)) {
    return { error: 'release_status must be released or upcoming.' };
  }

  const urls = {
    thumbnail_url: sanitizeUrl(body.thumbnail_url ?? ''),
    stream_url: sanitizeUrl(body.stream_url ?? ''),
    hls_url: sanitizeUrl(body.hls_url ?? ''),
    hindi_audio_url: sanitizeUrl(body.hindi_audio_url ?? ''),
    english_audio_url: sanitizeUrl(body.english_audio_url ?? ''),
    japanese_audio_url: sanitizeUrl(body.japanese_audio_url ?? ''),
    download_url: sanitizeUrl(body.download_url ?? ''),
  };
  for (const [k, v] of Object.entries(urls)) {
    if (v === null) return { error: `Invalid URL in field: ${k}` };
  }

  const subsRaw = typeof body.subtitles_json === 'string'
    ? (() => { try { return JSON.parse(body.subtitles_json); } catch { return {}; } })()
    : (body.subtitles_json || {});
  const subtitles = {};
  for (const lang of ['hi', 'en', 'ja']) {
    const val = sanitizeUrl(subsRaw[lang] ?? '');
    if (val === null) return { error: `Invalid subtitle URL for ${lang}` };
    if (val) subtitles[lang] = val;
  }

  return {
    data: {
      anime_id: animeId,
      season_id: seasonId,
      episode_number: episodeNumber,
      title,
      description: String(body.description ?? '').trim(),
      duration_seconds: toInt(body.duration_seconds, 1440, 10, 36000),
      ...urls,
      stream_type: streamType,
      subtitles_json: subtitles,
      is_hindi_dubbed: toBool(body.is_hindi_dubbed, Boolean(urls.hindi_audio_url)),
      release_status: releaseStatus,
      scheduled_at: body.scheduled_at ? String(body.scheduled_at).trim() : null,
      published_at: body.published_at ? String(body.published_at).trim() : (releaseStatus === 'released' ? new Date().toISOString() : null),
      rights_verified: toBool(body.rights_verified, false),
      download_enabled: toBool(body.download_enabled, false),
    },
  };
}

function validateBannerInput(body) {
  const title = String(body.title ?? '').trim();
  if (title.length < 2) return { error: 'Banner title is required.' };
  const imageUrl = sanitizeUrl(body.image_url ?? '/media/banners/crimson-blade-banner.svg', false);
  const ctaLink = sanitizeUrl(body.cta_link ?? '/', false);
  if (!imageUrl) return { error: 'Valid banner image_url is required.' };
  if (!ctaLink) return { error: 'Valid cta_link is required.' };
  return {
    data: {
      anime_id: body.anime_id ? String(body.anime_id).trim() : null,
      title,
      subtitle: String(body.subtitle ?? '').trim(),
      badge_text: String(body.badge_text ?? 'FEATURED').trim(),
      cta_label: String(body.cta_label ?? 'Watch Now').trim(),
      cta_link: ctaLink,
      image_url: imageUrl,
      sort_order: toInt(body.sort_order, 1, 1, 999),
      is_active: toBool(body.is_active, true),
    },
  };
}

function validateLiveStreamInput(body) {
  const title = String(body.title ?? '').trim();
  if (title.length < 2) return { error: 'Live stream title is required.' };
  const sourceType = body.source_type || 'hls';
  if (!['hls', 'mp4', 'youtube_live'].includes(sourceType)) {
    return { error: 'source_type must be hls, mp4, or youtube_live.' };
  }
  const status = body.status || 'scheduled';
  if (!['scheduled', 'live', 'ended'].includes(status)) {
    return { error: 'status must be scheduled, live, or ended.' };
  }
  const streamUrl = sanitizeUrl(body.stream_url ?? '');
  const thumbnailUrl = sanitizeUrl(body.thumbnail_url ?? '');
  if (streamUrl === null || thumbnailUrl === null) {
    return { error: 'Invalid stream_url or thumbnail_url.' };
  }
  const youtubeVideoId = sourceType === 'youtube_live'
    ? extractYoutubeVideoId(body.youtube_video_id || body.stream_url)
    : '';
  const embedAuthorized = toBool(body.embed_authorized, false);
  if (sourceType === 'youtube_live' && !youtubeVideoId) {
    return { error: 'Valid YouTube Live video ID or URL is required for youtube_live.' };
  }
  if (sourceType === 'youtube_live' && status === 'live' && !embedAuthorized) {
    return { error: 'Admin must confirm embed_authorized before going live with a YouTube Live embed.' };
  }

  return {
    data: {
      title,
      description: String(body.description ?? '').trim(),
      thumbnail_url: thumbnailUrl || '/media/banners/neon-ronin-banner.svg',
      source_type: sourceType,
      stream_url: streamUrl,
      youtube_video_id: youtubeVideoId,
      embed_authorized: embedAuthorized,
      status,
      scheduled_start: body.scheduled_start ? String(body.scheduled_start).trim() : null,
      is_featured: toBool(body.is_featured, true),
    },
  };
}

module.exports = {
  slugify,
  toBool,
  toInt,
  extractYoutubeVideoId,
  validateAnimeInput,
  validateSeasonInput,
  validateEpisodeInput,
  validateBannerInput,
  validateLiveStreamInput,
};
