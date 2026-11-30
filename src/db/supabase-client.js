'use strict';

const config = require('../config/env');

class SupabaseStore {
  constructor() {
    this.url = config.supabase.url;
    this.anonKey = config.supabase.anonKey;
    this.serviceKey = config.supabase.serviceRoleKey;
    this.bucket = config.supabase.bucket;
  }

  headers(extra = {}, useService = true) {
    const key = useService ? this.serviceKey : this.anonKey;
    return {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  async rest(tablePath, { method = 'GET', body, prefer, useService = true } = {}) {
    const headers = this.headers(prefer ? { Prefer: prefer } : {}, useService);
    const res = await fetch(`${this.url}/rest/v1/${tablePath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const msg = json?.message || json?.error_description || json?.error || `Supabase REST ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  async authRequest(endpoint, { method = 'POST', body, bearer } = {}) {
    const headers = {
      apikey: this.anonKey,
      'Content-Type': 'application/json',
    };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    const res = await fetch(`${this.url}/auth/v1/${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { error: json.msg || json.error_description || json.error || `Auth error ${res.status}` };
    }
    return { data: json };
  }

  async uploadToStorage(objectPath, buffer, contentType) {
    const cleanPath = objectPath.replace(/^\/+/, '');
    const res = await fetch(`${this.url}/storage/v1/object/${this.bucket}/${cleanPath}`, {
      method: 'POST',
      headers: {
        apikey: this.serviceKey,
        Authorization: `Bearer ${this.serviceKey}`,
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: buffer,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase storage upload failed: ${errText}`);
    }
    return `/api/media/supabase/${cleanPath}`;
  }

  async createSignedStorageUrl(objectPath, expiresInSeconds = 3600) {
    const cleanPath = objectPath.replace(/^\/+/, '');
    const res = await fetch(`${this.url}/storage/v1/object/sign/${this.bucket}/${cleanPath}`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    });
    const json = await res.json();
    if (!res.ok || !json.signedURL) {
      throw new Error(json.error || 'Failed to generate signed URL');
    }
    return `${this.url}/storage/v1${json.signedURL}`;
  }

  async getSiteSettings() {
    const rows = await this.rest("site_settings?id=eq.default&limit=1");
    if (rows && rows.length > 0) return rows[0];
    const created = await this.rest('site_settings', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        id: 'default',
        site_name: config.siteName,
        tagline: 'Live Anime Premieres & Hindi Dubbed Streaming',
        primary_language: 'hi',
        demo_mode: config.demoMode,
      },
    });
    return created[0];
  }

  async updateSiteSettings(patch) {
    const allowed = {};
    if (patch.site_name) allowed.site_name = String(patch.site_name).trim().slice(0, 60);
    if (patch.tagline !== undefined) allowed.tagline = String(patch.tagline).trim().slice(0, 140);
    if (['hi', 'en', 'ja'].includes(patch.primary_language)) allowed.primary_language = patch.primary_language;
    if (typeof patch.demo_mode === 'boolean') allowed.demo_mode = patch.demo_mode;
    allowed.updated_at = new Date().toISOString();
    const rows = await this.rest('site_settings?id=eq.default', {
      method: 'PATCH',
      prefer: 'return=representation',
      body: allowed,
    });
    return rows[0];
  }

  async registerUser({ email, password, displayName, role = 'viewer' }) {
    const adminCreate = await fetch(`${this.url}/auth/v1/admin/users`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        email: String(email).toLowerCase().trim(),
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      }),
    });
    const created = await adminCreate.json().catch(() => ({}));
    if (!adminCreate.ok) {
      return { error: created.msg || created.message || 'Registration failed.' };
    }
    const userId = created.id;
    const safeRole = role === 'admin' ? 'admin' : 'viewer';
    const profileRows = await this.rest('profiles', {
      method: 'POST',
      prefer: 'return=representation,resolution=merge-duplicates',
      body: {
        id: userId,
        email: String(email).toLowerCase().trim(),
        display_name: String(displayName || email.split('@')[0]).trim(),
        role: safeRole,
      },
    });
    return { user: profileRows[0] };
  }

  async authenticateUser({ email, password }) {
    const authRes = await this.authRequest('token?grant_type=password', {
      method: 'POST',
      body: { email: String(email).toLowerCase().trim(), password },
    });
    if (authRes.error) return { error: authRes.error };
    const uid = authRes.data?.user?.id;
    if (!uid) return { error: 'Authentication failed.' };
    const profile = await this.getUserById(uid);
    if (!profile) {
      return {
        user: {
          id: uid,
          email: authRes.data.user.email,
          display_name: authRes.data.user.user_metadata?.display_name || authRes.data.user.email.split('@')[0],
          role: 'viewer',
        },
      };
    }
    return { user: profile };
  }

  async getUserById(id) {
    const rows = await this.rest(`profiles?id=eq.${encodeURIComponent(id)}&select=id,email,display_name,role,created_at&limit=1`);
    return rows?.[0] || null;
  }

  async enrichAnimeList(animeList) {
    if (!animeList.length) return [];
    const seasons = await this.rest('seasons?select=id,anime_id,season_number');
    const episodes = await this.rest("episodes?release_status=eq.released&select=id,anime_id,season_id,episode_number,title,is_hindi_dubbed,published_at");
    const seasonMap = new Map(seasons.map((s) => [s.id, s]));

    return animeList.map((a) => {
      const aSeasons = seasons.filter((s) => s.anime_id === a.id);
      const aEps = episodes.filter((e) => e.anime_id === a.id);
      aEps.sort((x, y) => {
        const sx = seasonMap.get(x.season_id)?.season_number || 0;
        const sy = seasonMap.get(y.season_id)?.season_number || 0;
        if (sy !== sx) return sy - sx;
        return y.episode_number - x.episode_number;
      });
      const latest = aEps[0] || null;
      return {
        ...a,
        total_seasons: aSeasons.length,
        total_episodes: aEps.length,
        latest_episode: latest ? {
          id: latest.id,
          season_number: seasonMap.get(latest.season_id)?.season_number || 1,
          episode_number: latest.episode_number,
          title: latest.title,
          is_hindi_dubbed: Boolean(latest.is_hindi_dubbed),
          published_at: latest.published_at,
        } : null,
      };
    });
  }

  async listAnime({ q = '', genre = '', language = '', status = '', includeUnpublished = false, page = 1, limit = 24 } = {}) {
    const filters = [];
    if (!includeUnpublished) filters.push('is_published=eq.true');
    if (language === 'hi') filters.push('has_hindi_dub=eq.true');
    if (language === 'en') filters.push('has_english_dub=eq.true');
    if (language === 'ja') filters.push('has_japanese_audio=eq.true');
    if (status && ['airing', 'completed', 'upcoming'].includes(status)) filters.push(`status=eq.${status}`);
    if (q) {
      const safeQ = q.replace(/[(),]/g, '');
      filters.push(`or=(title.ilike.*${encodeURIComponent(safeQ)}*,alt_title.ilike.*${encodeURIComponent(safeQ)}*,synopsis.ilike.*${encodeURIComponent(safeQ)}*)`);
    }
    const qs = filters.length ? `&${filters.join('&')}` : '';
    const rows = await this.rest(`anime?select=*${qs}&order=is_trending.desc,trending_order.asc,updated_at.desc`);
    const filtered = genre
      ? rows.filter((r) => Array.isArray(r.genres) && r.genres.some((g) => String(g).toLowerCase().includes(genre.toLowerCase())))
      : rows;
    const total = filtered.length;
    const safeLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const paged = filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit);
    return {
      items: await this.enrichAnimeList(paged),
      pagination: { page: safePage, limit: safeLimit, total, total_pages: Math.max(1, Math.ceil(total / safeLimit)) },
    };
  }

  async getAnimeBySlugOrId(slugOrId, includeUnpublished = false) {
    const filter = includeUnpublished
      ? `or=(slug.eq.${encodeURIComponent(slugOrId)},id.eq.${encodeURIComponent(slugOrId)})`
      : `and=(is_published.eq.true,or(slug.eq.${encodeURIComponent(slugOrId)},id.eq.${encodeURIComponent(slugOrId)}))`;
    const rows = await this.rest(`anime?${filter}&limit=1`);
    const animeRow = rows?.[0];
    if (!animeRow) return null;
    const seasonsRows = await this.rest(`seasons?anime_id=eq.${animeRow.id}&order=season_number.asc`);
    const episodesRows = await this.rest(`episodes?anime_id=eq.${animeRow.id}&order=episode_number.asc`);
    const enriched = (await this.enrichAnimeList([animeRow]))[0];
    const seasons = seasonsRows.map((s) => {
      const eps = episodesRows.filter((e) => e.season_id === s.id).sort((a, b) => a.episode_number - b.episode_number);
      return {
        ...s,
        total_episodes: eps.length,
        released_episodes: eps.filter((e) => e.release_status === 'released').length,
        episodes: eps,
      };
    });
    return { ...enriched, seasons };
  }

  async createAnime(data) {
    const rows = await this.rest('anime', { method: 'POST', prefer: 'return=representation', body: data });
    return this.getAnimeBySlugOrId(rows[0].id, true);
  }

  async updateAnime(id, data) {
    const rows = await this.rest(`anime?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: data,
    });
    if (!rows.length) return null;
    return this.getAnimeBySlugOrId(id, true);
  }

  async deleteAnime(id) {
    await this.rest(`anime?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async createSeason(data) {
    const rows = await this.rest('seasons', { method: 'POST', prefer: 'return=representation', body: data });
    return rows[0];
  }

  async updateSeason(id, data) {
    const rows = await this.rest(`seasons?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=representation', body: data });
    return rows[0] || null;
  }

  async deleteSeason(id) {
    await this.rest(`seasons?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async getEpisodeById(id) {
    const rows = await this.rest(`episodes?id=eq.${encodeURIComponent(id)}&limit=1`);
    const ep = rows?.[0];
    if (!ep) return null;
    const [animeRows, seasonRows, allSeasons, allEps] = await Promise.all([
      this.rest(`anime?id=eq.${ep.anime_id}&limit=1`),
      this.rest(`seasons?id=eq.${ep.season_id}&limit=1`),
      this.rest(`seasons?anime_id=eq.${ep.anime_id}&order=season_number.asc`),
      this.rest(`episodes?anime_id=eq.${ep.anime_id}&select=id,season_id,episode_number,title,duration_seconds,is_hindi_dubbed,release_status`),
    ]);
    const animeRow = animeRows[0] || {};
    const seasonRow = seasonRows[0] || {};
    const seasonNumMap = new Map(allSeasons.map((s) => [s.id, s.season_number]));
    const siblings = allEps
      .map((item) => ({ ...item, season_number: seasonNumMap.get(item.season_id) || 1 }))
      .sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number);

    return {
      ...ep,
      anime_title: animeRow.title,
      anime_slug: animeRow.slug,
      anime_poster: animeRow.poster_url,
      anime_banner: animeRow.banner_url,
      season_number: seasonRow.season_number || 1,
      season_title: seasonRow.title || 'Season 1',
      all_episodes: siblings,
    };
  }

  async createEpisode(data) {
    const rows = await this.rest('episodes', { method: 'POST', prefer: 'return=representation', body: data });
    if (data.is_hindi_dubbed) {
      await this.rest(`anime?id=eq.${data.anime_id}`, { method: 'PATCH', body: { has_hindi_dub: true } });
    }
    return this.getEpisodeById(rows[0].id);
  }

  async updateEpisode(id, data) {
    const rows = await this.rest(`episodes?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=representation', body: data });
    if (!rows.length) return null;
    return this.getEpisodeById(id);
  }

  async deleteEpisode(id) {
    await this.rest(`episodes?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async listBanners(includeInactive = false) {
    const qs = includeInactive ? '' : 'is_active=eq.true&';
    return this.rest(`hero_banners?${qs}order=sort_order.asc,updated_at.desc`);
  }

  async createBanner(data) {
    const rows = await this.rest('hero_banners', { method: 'POST', prefer: 'return=representation', body: data });
    return rows[0];
  }

  async updateBanner(id, data) {
    const rows = await this.rest(`hero_banners?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=representation', body: data });
    return rows[0] || null;
  }

  async deleteBanner(id) {
    await this.rest(`hero_banners?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async listLiveStreams() {
    const rows = await this.rest('live_streams?order=is_featured.desc,scheduled_start.asc,updated_at.desc');
    const cutoff = new Date(Date.now() - 45000).toISOString();
    const hbs = await this.rest(`live_heartbeats?last_seen_at=gte.${encodeURIComponent(cutoff)}&select=live_stream_id`);
    return rows.map((r) => {
      const isLive = r.status === 'live';
      const hbCount = hbs.filter((h) => h.live_stream_id === r.id).length;
      return {
        ...r,
        is_live: isLive,
        viewer_count: isLive ? Math.max(Number(r.viewer_count || 0), hbCount) : 0,
      };
    }).sort((a, b) => {
      const rank = { live: 0, scheduled: 1, ended: 2 };
      return (rank[a.status] ?? 3) - (rank[b.status] ?? 3);
    });
  }

  async getLiveStreamById(id) {
    const list = await this.listLiveStreams();
    return list.find((s) => s.id === id) || null;
  }

  async createLiveStream(data) {
    const payload = { ...data, started_at: data.status === 'live' ? new Date().toISOString() : null, viewer_count: data.status === 'live' ? 1 : 0 };
    const rows = await this.rest('live_streams', { method: 'POST', prefer: 'return=representation', body: payload });
    return this.getLiveStreamById(rows[0].id);
  }

  async updateLiveStream(id, data) {
    const rows = await this.rest(`live_streams?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=representation', body: data });
    if (!rows.length) return null;
    return this.getLiveStreamById(id);
  }

  async setLiveStatus(id, status) {
    const cur = await this.getLiveStreamById(id);
    if (!cur) return null;
    if (status === 'live' && cur.source_type === 'youtube_live' && !cur.embed_authorized) {
      return { error: 'Cannot start YouTube Live stream until embed_authorized is verified by Admin.' };
    }
    const patch = status === 'live'
      ? { status: 'live', started_at: cur.started_at || new Date().toISOString(), ended_at: null, viewer_count: Math.max(1, cur.viewer_count || 1) }
      : status === 'ended'
        ? { status: 'ended', ended_at: new Date().toISOString(), viewer_count: 0 }
        : { status: 'scheduled', viewer_count: 0 };
    await this.rest(`live_streams?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
    return this.getLiveStreamById(id);
  }

  async deleteLiveStream(id) {
    await this.rest(`live_streams?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async recordLiveHeartbeat(liveStreamId, sessionKey) {
    const cur = await this.getLiveStreamById(liveStreamId);
    if (!cur || cur.status !== 'live') return { viewer_count: 0, is_live: false };
    await this.rest('live_heartbeats', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: { session_key: sessionKey, live_stream_id: liveStreamId, last_seen_at: new Date().toISOString() },
    });
    const refreshed = await this.getLiveStreamById(liveStreamId);
    return { viewer_count: refreshed.viewer_count, is_live: refreshed.is_live };
  }

  async getHomepageData(userId = null) {
    const [settings, banners, liveStreams, trending, hindi, popular, allAnime, seasons, releasedEps, upcomingEps] = await Promise.all([
      this.getSiteSettings(),
      this.listBanners(false),
      this.listLiveStreams(),
      this.rest('anime?is_published=eq.true&is_trending=eq.true&order=trending_order.asc&limit=12'),
      this.rest('anime?is_published=eq.true&has_hindi_dub=eq.true&order=updated_at.desc&limit=12'),
      this.rest('anime?is_published=eq.true&is_popular=eq.true&order=popular_order.asc&limit=12'),
      this.rest('anime?is_published=eq.true&select=id,title,slug,poster_url'),
      this.rest('seasons?select=id,season_number'),
      this.rest('episodes?release_status=eq.released&order=published_at.desc&limit=12'),
      this.rest('episodes?release_status=eq.upcoming&order=scheduled_at.asc&limit=12'),
    ]);

    const animeMap = new Map(allAnime.map((a) => [a.id, a]));
    const seasonMap = new Map(seasons.map((s) => [s.id, s]));
    const mapEpisode = (e) => ({
      ...e,
      anime_title: animeMap.get(e.anime_id)?.title || '',
      anime_slug: animeMap.get(e.anime_id)?.slug || '',
      anime_poster: animeMap.get(e.anime_id)?.poster_url || '',
      season_number: seasonMap.get(e.season_id)?.season_number || 1,
    });

    let continueWatching = [];
    if (userId) {
      const wpRows = await this.rest(`watch_progress?user_id=eq.${encodeURIComponent(userId)}&completed=eq.false&order=updated_at.desc&limit=10`);
      const epIds = wpRows.map((w) => w.episode_id);
      const eps = epIds.length ? await this.rest(`episodes?id=in.(${epIds.join(',')})`) : [];
      const epMap = new Map(eps.map((e) => [e.id, e]));
      continueWatching = wpRows.map((wp) => {
        const ep = epMap.get(wp.episode_id) || {};
        const an = animeMap.get(wp.anime_id) || {};
        return {
          ...wp,
          episode_title: ep.title || '',
          episode_number: ep.episode_number || 1,
          thumbnail_url: ep.thumbnail_url || '',
          season_number: seasonMap.get(ep.season_id)?.season_number || 1,
          anime_title: an.title || '',
          anime_slug: an.slug || '',
          anime_poster: an.poster_url || '',
        };
      });
    }

    return {
      settings,
      banners,
      live: {
        active: liveStreams.find((s) => s.status === 'live') || null,
        scheduled: liveStreams.filter((s) => s.status === 'scheduled'),
        all: liveStreams,
      },
      trending: await this.enrichAnimeList(trending),
      hindi_dubbed: await this.enrichAnimeList(hindi),
      recent_episodes: releasedEps.map(mapEpisode),
      popular: await this.enrichAnimeList(popular),
      upcoming_episodes: upcomingEps.map(mapEpisode),
      continue_watching: continueWatching,
    };
  }

  async saveWatchProgress({ userId, episodeId, positionSeconds, durationSeconds, audioLanguage, subtitleLanguage, completed }) {
    if (!userId) return null;
    const ep = await this.getEpisodeById(episodeId);
    if (!ep) return null;
    const dur = Number(durationSeconds || ep.duration_seconds || 1440);
    const pos = Math.max(0, Math.min(Number(positionSeconds || 0), dur));
    const rows = await this.rest('watch_progress?on_conflict=user_id,episode_id', {
      method: 'POST',
      prefer: 'return=representation,resolution=merge-duplicates',
      body: {
        user_id: userId,
        episode_id: episodeId,
        anime_id: ep.anime_id,
        position_seconds: pos,
        duration_seconds: dur,
        audio_language: audioLanguage || 'hi',
        subtitle_language: subtitleLanguage || 'en',
        completed: Boolean(completed || pos >= dur * 0.94),
        updated_at: new Date().toISOString(),
      },
    });
    return rows[0];
  }

  async recordView({ episodeId, userId = null }) {
    const ep = await this.getEpisodeById(episodeId);
    if (!ep) return false;
    await this.rest(`episodes?id=eq.${encodeURIComponent(episodeId)}`, {
      method: 'PATCH',
      body: { view_count: Number(ep.view_count || 0) + 1 },
    });
    await this.rest('analytics_events', {
      method: 'POST',
      body: { event_type: 'view', anime_id: ep.anime_id, episode_id: episodeId, user_id: userId },
    });
    return true;
  }

  async recordDownload({ episodeId, userId = null, ipHash }) {
    const ep = await this.getEpisodeById(episodeId);
    if (!ep) return false;
    await this.rest(`episodes?id=eq.${encodeURIComponent(episodeId)}`, {
      method: 'PATCH',
      body: { download_count: Number(ep.download_count || 0) + 1 },
    });
    await this.rest('download_logs', {
      method: 'POST',
      body: { episode_id: episodeId, user_id: userId, ip_hash: ipHash },
    });
    await this.rest('analytics_events', {
      method: 'POST',
      body: { event_type: 'download', anime_id: ep.anime_id, episode_id: episodeId, user_id: userId },
    });
    return true;
  }

  async getAdminAnalytics() {
    const [anime, seasons, episodes, users, liveStreams] = await Promise.all([
      this.rest('anime?select=id,title,slug,has_hindi_dub,rating'),
      this.rest('seasons?select=id'),
      this.rest('episodes?select=id,anime_id,is_hindi_dubbed,view_count,download_count'),
      this.rest('profiles?select=id'),
      this.listLiveStreams(),
    ]);
    const videoViews = episodes.reduce((a, e) => a + Number(e.view_count || 0), 0);
    const downloads = episodes.reduce((a, e) => a + Number(e.download_count || 0), 0);
    const liveViewers = liveStreams.filter((s) => s.status === 'live').reduce((a, s) => a + Number(s.viewer_count || 0), 0);
    const topAnime = anime.map((an) => {
      const eps = episodes.filter((e) => e.anime_id === an.id);
      return {
        id: an.id,
        title: an.title,
        slug: an.slug,
        has_hindi_dub: Boolean(an.has_hindi_dub),
        views: eps.reduce((a, e) => a + Number(e.view_count || 0), 0),
        downloads: eps.reduce((a, e) => a + Number(e.download_count || 0), 0),
      };
    }).sort((a, b) => b.views - a.views).slice(0, 5);

    return {
      totals: {
        anime: anime.length,
        seasons: seasons.length,
        episodes: episodes.length,
        hindi_episodes: episodes.filter((e) => e.is_hindi_dubbed).length,
        users: users.length,
        video_views: videoViews,
        downloads,
        live_viewers: liveViewers,
      },
      top_anime: topAnime,
    };
  }
}

module.exports = SupabaseStore;
