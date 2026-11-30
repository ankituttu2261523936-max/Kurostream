'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config/env');
const { hashPassword, verifyPassword } = require('../lib/security');

function uuid() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

class SqliteStore {
  constructor(dbPath = config.sqlitePath) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  initSchema() {
    this.db.exec(`
      create table if not exists site_settings (
        id text primary key default 'default',
        site_name text not null default 'KuroStream',
        tagline text not null default 'Live Anime Premieres & Hindi Dubbed Streaming',
        primary_language text not null default 'hi',
        demo_mode integer not null default 1,
        updated_at text not null
      );

      create table if not exists profiles (
        id text primary key,
        email text unique not null,
        display_name text not null,
        password_hash text not null,
        role text not null default 'viewer' check (role in ('viewer', 'admin')),
        created_at text not null
      );

      create table if not exists anime (
        id text primary key,
        slug text unique not null,
        title text not null,
        alt_title text default '',
        synopsis text not null,
        genres text not null default '[]',
        studio text not null default '',
        release_year integer not null default 2026,
        rating real not null default 8.5,
        status text not null default 'airing' check (status in ('airing', 'completed', 'upcoming')),
        poster_url text not null default '',
        banner_url text not null default '',
        has_hindi_dub integer not null default 0,
        has_english_dub integer not null default 1,
        has_japanese_audio integer not null default 1,
        is_trending integer not null default 0,
        trending_order integer not null default 100,
        is_popular integer not null default 0,
        popular_order integer not null default 100,
        is_published integer not null default 1,
        rights_owner text not null default '',
        license_note text not null default '',
        created_at text not null,
        updated_at text not null
      );

      create table if not exists seasons (
        id text primary key,
        anime_id text not null references anime(id) on delete cascade,
        season_number integer not null,
        title text not null,
        synopsis text default '',
        release_year integer not null default 2026,
        created_at text not null,
        updated_at text not null,
        unique (anime_id, season_number)
      );

      create table if not exists episodes (
        id text primary key,
        anime_id text not null references anime(id) on delete cascade,
        season_id text not null references seasons(id) on delete cascade,
        episode_number integer not null,
        title text not null,
        description text default '',
        duration_seconds integer not null default 1440,
        thumbnail_url text default '',
        stream_type text not null default 'mp4' check (stream_type in ('mp4', 'hls', 'demo')),
        stream_url text default '',
        hls_url text default '',
        hindi_audio_url text default '',
        english_audio_url text default '',
        japanese_audio_url text default '',
        subtitles_json text not null default '{}',
        is_hindi_dubbed integer not null default 0,
        release_status text not null default 'released' check (release_status in ('released', 'upcoming')),
        scheduled_at text,
        published_at text,
        rights_verified integer not null default 0,
        download_enabled integer not null default 0,
        download_url text default '',
        view_count integer not null default 0,
        download_count integer not null default 0,
        created_at text not null,
        updated_at text not null,
        unique (season_id, episode_number)
      );

      create table if not exists hero_banners (
        id text primary key,
        anime_id text references anime(id) on delete set null,
        title text not null,
        subtitle text default '',
        badge_text text not null default 'FEATURED',
        cta_label text not null default 'Watch Now',
        cta_link text not null default '/',
        image_url text not null,
        sort_order integer not null default 1,
        is_active integer not null default 1,
        created_at text not null,
        updated_at text not null
      );

      create table if not exists live_streams (
        id text primary key,
        title text not null,
        description text default '',
        thumbnail_url text default '',
        source_type text not null default 'hls' check (source_type in ('hls', 'mp4', 'youtube_live')),
        stream_url text default '',
        youtube_video_id text default '',
        embed_authorized integer not null default 0,
        status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
        scheduled_start text,
        started_at text,
        ended_at text,
        viewer_count integer not null default 0,
        is_featured integer not null default 0,
        created_at text not null,
        updated_at text not null
      );

      create table if not exists watch_progress (
        id text primary key,
        user_id text references profiles(id) on delete cascade,
        episode_id text not null references episodes(id) on delete cascade,
        anime_id text not null references anime(id) on delete cascade,
        position_seconds integer not null default 0,
        duration_seconds integer not null default 1440,
        audio_language text not null default 'hi',
        subtitle_language text not null default 'en',
        completed integer not null default 0,
        updated_at text not null,
        unique (user_id, episode_id)
      );

      create table if not exists analytics_events (
        id text primary key,
        event_type text not null check (event_type in ('view', 'download', 'live_join')),
        anime_id text references anime(id) on delete set null,
        episode_id text references episodes(id) on delete set null,
        live_stream_id text references live_streams(id) on delete set null,
        user_id text references profiles(id) on delete set null,
        metadata_json text not null default '{}',
        created_at text not null
      );

      create table if not exists live_heartbeats (
        session_key text primary key,
        live_stream_id text not null references live_streams(id) on delete cascade,
        last_seen_at text not null
      );

      create table if not exists download_logs (
        id text primary key,
        episode_id text not null references episodes(id) on delete cascade,
        user_id text references profiles(id) on delete set null,
        ip_hash text not null,
        created_at text not null
      );
    `);
  }

  normalizeAnime(row) {
    if (!row) return null;
    let genres = [];
    try {
      genres = typeof row.genres === 'string' ? JSON.parse(row.genres) : (row.genres || []);
    } catch {
      genres = [];
    }
    return {
      ...row,
      genres,
      has_hindi_dub: Boolean(row.has_hindi_dub),
      has_english_dub: Boolean(row.has_english_dub),
      has_japanese_audio: Boolean(row.has_japanese_audio),
      is_trending: Boolean(row.is_trending),
      is_popular: Boolean(row.is_popular),
      is_published: Boolean(row.is_published),
    };
  }

  normalizeEpisode(row) {
    if (!row) return null;
    let subtitles = {};
    try {
      subtitles = typeof row.subtitles_json === 'string'
        ? JSON.parse(row.subtitles_json)
        : (row.subtitles_json || {});
    } catch {
      subtitles = {};
    }
    return {
      ...row,
      subtitles_json: subtitles,
      is_hindi_dubbed: Boolean(row.is_hindi_dubbed),
      rights_verified: Boolean(row.rights_verified),
      download_enabled: Boolean(row.download_enabled),
    };
  }

  normalizeBanner(row) {
    if (!row) return null;
    return { ...row, is_active: Boolean(row.is_active) };
  }

  normalizeLive(row) {
    if (!row) return null;
    const cutoff = new Date(Date.now() - 45000).toISOString();
    const hb = this.db.prepare(
      'select count(*) as cnt from live_heartbeats where live_stream_id = ? and last_seen_at >= ?'
    ).get(row.id, cutoff);
    const activeHeartbeatCount = Number(hb?.cnt || 0);
    const isLive = row.status === 'live';
    return {
      ...row,
      embed_authorized: Boolean(row.embed_authorized),
      is_featured: Boolean(row.is_featured),
      is_live: isLive,
      viewer_count: isLive ? Math.max(Number(row.viewer_count || 0), activeHeartbeatCount) : 0,
    };
  }

  async getSiteSettings() {
    let row = this.db.prepare("select * from site_settings where id = 'default'").get();
    if (!row) {
      const ts = nowIso();
      this.db.prepare(
        "insert into site_settings (id, site_name, tagline, primary_language, demo_mode, updated_at) values ('default', ?, ?, 'hi', ?, ?)"
      ).run(config.siteName, 'Live Anime Premieres & Hindi Dubbed Streaming', config.demoMode ? 1 : 0, ts);
      row = this.db.prepare("select * from site_settings where id = 'default'").get();
    }
    return { ...row, demo_mode: Boolean(row.demo_mode) };
  }

  async updateSiteSettings(patch) {
    const current = await this.getSiteSettings();
    const next = {
      site_name: patch.site_name ? String(patch.site_name).trim().slice(0, 60) : current.site_name,
      tagline: patch.tagline !== undefined ? String(patch.tagline).trim().slice(0, 140) : current.tagline,
      primary_language: ['hi', 'en', 'ja'].includes(patch.primary_language) ? patch.primary_language : current.primary_language,
      demo_mode: typeof patch.demo_mode === 'boolean' ? (patch.demo_mode ? 1 : 0) : (current.demo_mode ? 1 : 0),
      updated_at: nowIso(),
    };
    this.db.prepare(
      "update site_settings set site_name = ?, tagline = ?, primary_language = ?, demo_mode = ?, updated_at = ? where id = 'default'"
    ).run(next.site_name, next.tagline, next.primary_language, next.demo_mode, next.updated_at);
    return this.getSiteSettings();
  }

  // Auth / Profiles
  async registerUser({ email, password, displayName, role = 'viewer' }) {
    const cleanEmail = String(email).toLowerCase().trim();
    const existing = this.db.prepare('select id from profiles where email = ?').get(cleanEmail);
    if (existing) {
      return { error: 'An account with this email already exists.' };
    }
    const id = uuid();
    const ts = nowIso();
    const safeRole = role === 'admin' ? 'admin' : 'viewer';
    this.db.prepare(
      'insert into profiles (id, email, display_name, password_hash, role, created_at) values (?, ?, ?, ?, ?, ?)'
    ).run(id, cleanEmail, String(displayName || cleanEmail.split('@')[0]).trim(), hashPassword(password), safeRole, ts);
    return {
      user: { id, email: cleanEmail, display_name: String(displayName || cleanEmail.split('@')[0]).trim(), role: safeRole, created_at: ts },
    };
  }

  async authenticateUser({ email, password }) {
    const cleanEmail = String(email).toLowerCase().trim();
    const row = this.db.prepare('select * from profiles where email = ?').get(cleanEmail);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return { error: 'Invalid email or password.' };
    }
    return {
      user: { id: row.id, email: row.email, display_name: row.display_name, role: row.role, created_at: row.created_at },
    };
  }

  async getUserById(id) {
    const row = this.db.prepare('select id, email, display_name, role, created_at from profiles where id = ?').get(id);
    return row || null;
  }

  // Anime Catalog + Smart Episode enrichment
  enrichAnimeSummary(animeRow) {
    const a = this.normalizeAnime(animeRow);
    const seasonsCount = this.db.prepare('select count(*) as cnt from seasons where anime_id = ?').get(a.id)?.cnt || 0;
    const epCount = this.db.prepare("select count(*) as cnt from episodes where anime_id = ? and release_status = 'released'").get(a.id)?.cnt || 0;
    const latestEp = this.db.prepare(`
      select e.id, e.episode_number, e.title, e.is_hindi_dubbed, e.published_at, s.season_number
      from episodes e
      join seasons s on s.id = e.season_id
      where e.anime_id = ? and e.release_status = 'released'
      order by s.season_number desc, e.episode_number desc
      limit 1
    `).get(a.id);

    return {
      ...a,
      total_seasons: Number(seasonsCount),
      total_episodes: Number(epCount),
      latest_episode: latestEp ? {
        id: latestEp.id,
        season_number: latestEp.season_number,
        episode_number: latestEp.episode_number,
        title: latestEp.title,
        is_hindi_dubbed: Boolean(latestEp.is_hindi_dubbed),
        published_at: latestEp.published_at,
      } : null,
    };
  }

  async listAnime({ q = '', genre = '', language = '', status = '', includeUnpublished = false, page = 1, limit = 24 } = {}) {
    const clauses = [];
    const params = [];
    if (!includeUnpublished) {
      clauses.push('is_published = 1');
    }
    if (q) {
      clauses.push('(lower(title) like ? or lower(alt_title) like ? or lower(synopsis) like ? or lower(genres) like ?)');
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like, like);
    }
    if (genre) {
      clauses.push('lower(genres) like ?');
      params.push(`%${genre.toLowerCase()}%`);
    }
    if (language === 'hi') clauses.push('has_hindi_dub = 1');
    if (language === 'en') clauses.push('has_english_dub = 1');
    if (language === 'ja') clauses.push('has_japanese_audio = 1');
    if (status && ['airing', 'completed', 'upcoming'].includes(status)) {
      clauses.push('status = ?');
      params.push(status);
    }

    const whereSql = clauses.length ? `where ${clauses.join(' and ')}` : '';
    const totalRow = this.db.prepare(`select count(*) as cnt from anime ${whereSql}`).get(...params);
    const total = Number(totalRow?.cnt || 0);
    const safeLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const rows = this.db.prepare(
      `select * from anime ${whereSql} order by is_trending desc, trending_order asc, updated_at desc limit ? offset ?`
    ).all(...params, safeLimit, offset);

    return {
      items: rows.map((r) => this.enrichAnimeSummary(r)),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        total_pages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async getAnimeBySlugOrId(slugOrId, includeUnpublished = false) {
    const row = this.db.prepare(
      includeUnpublished
        ? 'select * from anime where slug = ? or id = ? limit 1'
        : 'select * from anime where (slug = ? or id = ?) and is_published = 1 limit 1'
    ).get(slugOrId, slugOrId);
    if (!row) return null;

    const seasonsRows = this.db.prepare(
      'select * from seasons where anime_id = ? order by season_number asc'
    ).all(row.id);

    const episodesRows = this.db.prepare(
      'select * from episodes where anime_id = ? order by episode_number asc'
    ).all(row.id).map((e) => this.normalizeEpisode(e));

    const seasons = seasonsRows.map((s) => {
      const seasonEps = episodesRows
        .filter((e) => e.season_id === s.id)
        .sort((a, b) => a.episode_number - b.episode_number);
      const releasedCount = seasonEps.filter((e) => e.release_status === 'released').length;
      return {
        ...s,
        total_episodes: seasonEps.length,
        released_episodes: releasedCount,
        episodes: seasonEps,
      };
    });

    return {
      ...this.enrichAnimeSummary(row),
      seasons,
    };
  }

  async createAnime(data) {
    const id = uuid();
    const ts = nowIso();
    let slug = data.slug;
    const dup = this.db.prepare('select id from anime where slug = ?').get(slug);
    if (dup) slug = `${slug}-${id.slice(0, 6)}`;

    this.db.prepare(`
      insert into anime (
        id, slug, title, alt_title, synopsis, genres, studio, release_year, rating, status,
        poster_url, banner_url, has_hindi_dub, has_english_dub, has_japanese_audio,
        is_trending, trending_order, is_popular, popular_order, is_published,
        rights_owner, license_note, created_at, updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, slug, data.title, data.alt_title, data.synopsis, JSON.stringify(data.genres),
      data.studio, data.release_year, data.rating, data.status,
      data.poster_url, data.banner_url,
      data.has_hindi_dub ? 1 : 0, data.has_english_dub ? 1 : 0, data.has_japanese_audio ? 1 : 0,
      data.is_trending ? 1 : 0, data.trending_order,
      data.is_popular ? 1 : 0, data.popular_order,
      data.is_published ? 1 : 0,
      data.rights_owner, data.license_note, ts, ts
    );
    return this.getAnimeBySlugOrId(id, true);
  }

  async updateAnime(id, data) {
    const existing = this.db.prepare('select * from anime where id = ?').get(id);
    if (!existing) return null;
    const ts = nowIso();
    const next = { ...this.normalizeAnime(existing), ...data };
    this.db.prepare(`
      update anime set
        slug = ?, title = ?, alt_title = ?, synopsis = ?, genres = ?, studio = ?,
        release_year = ?, rating = ?, status = ?, poster_url = ?, banner_url = ?,
        has_hindi_dub = ?, has_english_dub = ?, has_japanese_audio = ?,
        is_trending = ?, trending_order = ?, is_popular = ?, popular_order = ?,
        is_published = ?, rights_owner = ?, license_note = ?, updated_at = ?
      where id = ?
    `).run(
      next.slug, next.title, next.alt_title, next.synopsis, JSON.stringify(next.genres),
      next.studio, next.release_year, next.rating, next.status, next.poster_url, next.banner_url,
      next.has_hindi_dub ? 1 : 0, next.has_english_dub ? 1 : 0, next.has_japanese_audio ? 1 : 0,
      next.is_trending ? 1 : 0, next.trending_order, next.is_popular ? 1 : 0, next.popular_order,
      next.is_published ? 1 : 0, next.rights_owner, next.license_note, ts, id
    );
    return this.getAnimeBySlugOrId(id, true);
  }

  async deleteAnime(id) {
    const res = this.db.prepare('delete from anime where id = ?').run(id);
    return res.changes > 0;
  }

  // Seasons
  async createSeason(data) {
    const id = uuid();
    const ts = nowIso();
    this.db.prepare(`
      insert into seasons (id, anime_id, season_number, title, synopsis, release_year, created_at, updated_at)
      values (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, data.anime_id, data.season_number, data.title, data.synopsis, data.release_year, ts, ts);
    return this.db.prepare('select * from seasons where id = ?').get(id);
  }

  async updateSeason(id, data) {
    const existing = this.db.prepare('select * from seasons where id = ?').get(id);
    if (!existing) return null;
    const ts = nowIso();
    this.db.prepare(`
      update seasons set season_number = ?, title = ?, synopsis = ?, release_year = ?, updated_at = ?
      where id = ?
    `).run(
      data.season_number ?? existing.season_number,
      data.title ?? existing.title,
      data.synopsis ?? existing.synopsis,
      data.release_year ?? existing.release_year,
      ts,
      id
    );
    return this.db.prepare('select * from seasons where id = ?').get(id);
  }

  async deleteSeason(id) {
    const res = this.db.prepare('delete from seasons where id = ?').run(id);
    return res.changes > 0;
  }

  // Episodes
  async getEpisodeById(id) {
    const row = this.db.prepare(`
      select e.*, a.title as anime_title, a.slug as anime_slug, a.poster_url as anime_poster,
             a.banner_url as anime_banner, s.season_number, s.title as season_title
      from episodes e
      join anime a on a.id = e.anime_id
      join seasons s on s.id = e.season_id
      where e.id = ?
    `).get(id);
    if (!row) return null;

    const siblings = this.db.prepare(`
      select e.id, e.episode_number, e.title, e.duration_seconds, e.is_hindi_dubbed, e.release_status, s.season_number
      from episodes e
      join seasons s on s.id = e.season_id
      where e.anime_id = ?
      order by s.season_number asc, e.episode_number asc
    `).all(row.anime_id).map((ep) => ({
      ...ep,
      is_hindi_dubbed: Boolean(ep.is_hindi_dubbed),
    }));

    return {
      ...this.normalizeEpisode(row),
      anime_title: row.anime_title,
      anime_slug: row.anime_slug,
      anime_poster: row.anime_poster,
      anime_banner: row.anime_banner,
      season_number: row.season_number,
      season_title: row.season_title,
      all_episodes: siblings,
    };
  }

  async createEpisode(data) {
    const id = uuid();
    const ts = nowIso();
    this.db.prepare(`
      insert into episodes (
        id, anime_id, season_id, episode_number, title, description, duration_seconds,
        thumbnail_url, stream_type, stream_url, hls_url, hindi_audio_url, english_audio_url,
        japanese_audio_url, subtitles_json, is_hindi_dubbed, release_status, scheduled_at,
        published_at, rights_verified, download_enabled, download_url, created_at, updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.anime_id, data.season_id, data.episode_number, data.title, data.description,
      data.duration_seconds, data.thumbnail_url, data.stream_type, data.stream_url, data.hls_url,
      data.hindi_audio_url, data.english_audio_url, data.japanese_audio_url,
      JSON.stringify(data.subtitles_json || {}), data.is_hindi_dubbed ? 1 : 0,
      data.release_status, data.scheduled_at, data.published_at,
      data.rights_verified ? 1 : 0, data.download_enabled ? 1 : 0, data.download_url, ts, ts
    );
    if (data.is_hindi_dubbed) {
      this.db.prepare('update anime set has_hindi_dub = 1, updated_at = ? where id = ?').run(ts, data.anime_id);
    }
    return this.getEpisodeById(id);
  }

  async updateEpisode(id, data) {
    const existing = this.db.prepare('select * from episodes where id = ?').get(id);
    if (!existing) return null;
    const ts = nowIso();
    const cur = this.normalizeEpisode(existing);
    const next = { ...cur, ...data };
    const publishedAt = next.release_status === 'released' && !next.published_at ? ts : next.published_at;
    this.db.prepare(`
      update episodes set
        anime_id = ?, season_id = ?, episode_number = ?, title = ?, description = ?,
        duration_seconds = ?, thumbnail_url = ?, stream_type = ?, stream_url = ?, hls_url = ?,
        hindi_audio_url = ?, english_audio_url = ?, japanese_audio_url = ?, subtitles_json = ?,
        is_hindi_dubbed = ?, release_status = ?, scheduled_at = ?, published_at = ?,
        rights_verified = ?, download_enabled = ?, download_url = ?, updated_at = ?
      where id = ?
    `).run(
      next.anime_id, next.season_id, next.episode_number, next.title, next.description,
      next.duration_seconds, next.thumbnail_url, next.stream_type, next.stream_url, next.hls_url,
      next.hindi_audio_url, next.english_audio_url, next.japanese_audio_url,
      JSON.stringify(next.subtitles_json || {}), next.is_hindi_dubbed ? 1 : 0,
      next.release_status, next.scheduled_at, publishedAt,
      next.rights_verified ? 1 : 0, next.download_enabled ? 1 : 0, next.download_url, ts, id
    );
    return this.getEpisodeById(id);
  }

  async deleteEpisode(id) {
    const res = this.db.prepare('delete from episodes where id = ?').run(id);
    return res.changes > 0;
  }

  // Hero Banners
  async listBanners(includeInactive = false) {
    const sql = includeInactive
      ? 'select * from hero_banners order by sort_order asc, updated_at desc'
      : 'select * from hero_banners where is_active = 1 order by sort_order asc, updated_at desc';
    return this.db.prepare(sql).all().map((b) => this.normalizeBanner(b));
  }

  async createBanner(data) {
    const id = uuid();
    const ts = nowIso();
    this.db.prepare(`
      insert into hero_banners (id, anime_id, title, subtitle, badge_text, cta_label, cta_link, image_url, sort_order, is_active, created_at, updated_at)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.anime_id, data.title, data.subtitle, data.badge_text, data.cta_label,
      data.cta_link, data.image_url, data.sort_order, data.is_active ? 1 : 0, ts, ts
    );
    return this.normalizeBanner(this.db.prepare('select * from hero_banners where id = ?').get(id));
  }

  async updateBanner(id, data) {
    const existing = this.db.prepare('select * from hero_banners where id = ?').get(id);
    if (!existing) return null;
    const next = { ...this.normalizeBanner(existing), ...data };
    this.db.prepare(`
      update hero_banners set anime_id = ?, title = ?, subtitle = ?, badge_text = ?, cta_label = ?, cta_link = ?, image_url = ?, sort_order = ?, is_active = ?, updated_at = ?
      where id = ?
    `).run(
      next.anime_id, next.title, next.subtitle, next.badge_text, next.cta_label,
      next.cta_link, next.image_url, next.sort_order, next.is_active ? 1 : 0, nowIso(), id
    );
    return this.normalizeBanner(this.db.prepare('select * from hero_banners where id = ?').get(id));
  }

  async deleteBanner(id) {
    return this.db.prepare('delete from hero_banners where id = ?').run(id).changes > 0;
  }

  // Live Streams
  async listLiveStreams() {
    const rows = this.db.prepare(`
      select * from live_streams
      order by case status when 'live' then 0 when 'scheduled' then 1 else 2 end,
               is_featured desc, scheduled_start asc, updated_at desc
    `).all();
    return rows.map((r) => this.normalizeLive(r));
  }

  async getLiveStreamById(id) {
    const row = this.db.prepare('select * from live_streams where id = ?').get(id);
    return this.normalizeLive(row);
  }

  async createLiveStream(data) {
    const id = uuid();
    const ts = nowIso();
    const startedAt = data.status === 'live' ? ts : null;
    this.db.prepare(`
      insert into live_streams (
        id, title, description, thumbnail_url, source_type, stream_url, youtube_video_id,
        embed_authorized, status, scheduled_start, started_at, viewer_count, is_featured, created_at, updated_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.title, data.description, data.thumbnail_url, data.source_type, data.stream_url,
      data.youtube_video_id, data.embed_authorized ? 1 : 0, data.status, data.scheduled_start,
      startedAt, data.status === 'live' ? 1 : 0, data.is_featured ? 1 : 0, ts, ts
    );
    return this.getLiveStreamById(id);
  }

  async updateLiveStream(id, data) {
    const existing = this.db.prepare('select * from live_streams where id = ?').get(id);
    if (!existing) return null;
    const cur = this.normalizeLive(existing);
    const next = { ...cur, ...data };
    const ts = nowIso();
    const startedAt = next.status === 'live' ? (cur.started_at || ts) : cur.started_at;
    const endedAt = next.status === 'ended' ? ts : (next.status === 'live' ? null : cur.ended_at);
    this.db.prepare(`
      update live_streams set
        title = ?, description = ?, thumbnail_url = ?, source_type = ?, stream_url = ?,
        youtube_video_id = ?, embed_authorized = ?, status = ?, scheduled_start = ?,
        started_at = ?, ended_at = ?, is_featured = ?, updated_at = ?
      where id = ?
    `).run(
      next.title, next.description, next.thumbnail_url, next.source_type, next.stream_url,
      next.youtube_video_id, next.embed_authorized ? 1 : 0, next.status, next.scheduled_start,
      startedAt, endedAt, next.is_featured ? 1 : 0, ts, id
    );
    return this.getLiveStreamById(id);
  }

  async setLiveStatus(id, status) {
    const existing = this.db.prepare('select * from live_streams where id = ?').get(id);
    if (!existing) return null;
    if (status === 'live' && existing.source_type === 'youtube_live' && !existing.embed_authorized) {
      return { error: 'Cannot start YouTube Live stream until embed_authorized is verified by Admin.' };
    }
    const ts = nowIso();
    if (status === 'live') {
      this.db.prepare("update live_streams set status = 'live', started_at = coalesce(started_at, ?), ended_at = null, viewer_count = case when viewer_count < 1 then 1 else viewer_count end, updated_at = ? where id = ?").run(ts, ts, id);
    } else if (status === 'ended') {
      this.db.prepare("update live_streams set status = 'ended', ended_at = ?, viewer_count = 0, updated_at = ? where id = ?").run(ts, ts, id);
      this.db.prepare('delete from live_heartbeats where live_stream_id = ?').run(id);
    } else {
      this.db.prepare("update live_streams set status = 'scheduled', viewer_count = 0, updated_at = ? where id = ?").run(ts, id);
    }
    return this.getLiveStreamById(id);
  }

  async deleteLiveStream(id) {
    return this.db.prepare('delete from live_streams where id = ?').run(id).changes > 0;
  }

  async recordLiveHeartbeat(liveStreamId, sessionKey) {
    const stream = this.db.prepare('select id, status from live_streams where id = ?').get(liveStreamId);
    if (!stream || stream.status !== 'live') return { viewer_count: 0, is_live: false };
    const ts = nowIso();
    this.db.prepare(`
      insert into live_heartbeats (session_key, live_stream_id, last_seen_at) values (?, ?, ?)
      on conflict(session_key) do update set live_stream_id = excluded.live_stream_id, last_seen_at = excluded.last_seen_at
    `).run(sessionKey, liveStreamId, ts);
    const updated = this.normalizeLive(this.db.prepare('select * from live_streams where id = ?').get(liveStreamId));
    return { viewer_count: updated.viewer_count, is_live: updated.is_live };
  }

  // Homepage Bootstrap
  async getHomepageData(userId = null) {
    const settings = await this.getSiteSettings();
    const banners = await this.listBanners(false);
    const liveStreams = await this.listLiveStreams();
    const activeLive = liveStreams.find((s) => s.status === 'live') || null;
    const scheduledLive = liveStreams.filter((s) => s.status === 'scheduled');

    const trendingRows = this.db.prepare(
      'select * from anime where is_published = 1 and is_trending = 1 order by trending_order asc, updated_at desc limit 12'
    ).all();
    const hindiRows = this.db.prepare(
      'select * from anime where is_published = 1 and has_hindi_dub = 1 order by updated_at desc limit 12'
    ).all();
    const popularRows = this.db.prepare(
      'select * from anime where is_published = 1 and is_popular = 1 order by popular_order asc, rating desc limit 12'
    ).all();

    const recentEpisodes = this.db.prepare(`
      select e.*, a.title as anime_title, a.slug as anime_slug, a.poster_url as anime_poster, s.season_number
      from episodes e
      join anime a on a.id = e.anime_id
      join seasons s on s.id = e.season_id
      where a.is_published = 1 and e.release_status = 'released'
      order by coalesce(e.published_at, e.created_at) desc
      limit 12
    `).all().map((e) => ({
      ...this.normalizeEpisode(e),
      anime_title: e.anime_title,
      anime_slug: e.anime_slug,
      anime_poster: e.anime_poster,
      season_number: e.season_number,
    }));

    const upcomingEpisodes = this.db.prepare(`
      select e.*, a.title as anime_title, a.slug as anime_slug, a.poster_url as anime_poster, s.season_number
      from episodes e
      join anime a on a.id = e.anime_id
      join seasons s on s.id = e.season_id
      where a.is_published = 1 and e.release_status = 'upcoming'
      order by coalesce(e.scheduled_at, e.created_at) asc
      limit 12
    `).all().map((e) => ({
      ...this.normalizeEpisode(e),
      anime_title: e.anime_title,
      anime_slug: e.anime_slug,
      anime_poster: e.anime_poster,
      season_number: e.season_number,
    }));

    let continueWatching = [];
    if (userId) {
      continueWatching = this.db.prepare(`
        select wp.*, e.title as episode_title, e.episode_number, e.thumbnail_url,
               s.season_number, a.title as anime_title, a.slug as anime_slug, a.poster_url as anime_poster
        from watch_progress wp
        join episodes e on e.id = wp.episode_id
        join seasons s on s.id = e.season_id
        join anime a on a.id = wp.anime_id
        where wp.user_id = ? and wp.completed = 0
        order by wp.updated_at desc
        limit 10
      `).all(userId);
    }

    return {
      settings,
      banners,
      live: {
        active: activeLive,
        scheduled: scheduledLive,
        all: liveStreams,
      },
      trending: trendingRows.map((r) => this.enrichAnimeSummary(r)),
      hindi_dubbed: hindiRows.map((r) => this.enrichAnimeSummary(r)),
      recent_episodes: recentEpisodes,
      popular: popularRows.map((r) => this.enrichAnimeSummary(r)),
      upcoming_episodes: upcomingEpisodes,
      continue_watching: continueWatching,
    };
  }

  // Watch progress & Analytics
  async saveWatchProgress({ userId, episodeId, positionSeconds, durationSeconds, audioLanguage, subtitleLanguage, completed }) {
    if (!userId) return null;
    const ep = this.db.prepare('select id, anime_id, duration_seconds from episodes where id = ?').get(episodeId);
    if (!ep) return null;
    const ts = nowIso();
    const dur = Number(durationSeconds || ep.duration_seconds || 1440);
    const pos = Math.max(0, Math.min(Number(positionSeconds || 0), dur));
    const isCompleted = completed ? 1 : (pos >= dur * 0.94 ? 1 : 0);
    const existing = this.db.prepare('select id from watch_progress where user_id = ? and episode_id = ?').get(userId, episodeId);
    if (existing) {
      this.db.prepare(`
        update watch_progress set position_seconds = ?, duration_seconds = ?, audio_language = ?, subtitle_language = ?, completed = ?, updated_at = ?
        where id = ?
      `).run(pos, dur, audioLanguage || 'hi', subtitleLanguage || 'en', isCompleted, ts, existing.id);
    } else {
      this.db.prepare(`
        insert into watch_progress (id, user_id, episode_id, anime_id, position_seconds, duration_seconds, audio_language, subtitle_language, completed, updated_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(uuid(), userId, episodeId, ep.anime_id, pos, dur, audioLanguage || 'hi', subtitleLanguage || 'en', isCompleted, ts);
    }
    return this.db.prepare('select * from watch_progress where user_id = ? and episode_id = ?').get(userId, episodeId);
  }

  async recordView({ episodeId, userId = null }) {
    const ep = this.db.prepare('select id, anime_id from episodes where id = ?').get(episodeId);
    if (!ep) return false;
    this.db.prepare('update episodes set view_count = view_count + 1 where id = ?').run(episodeId);
    this.db.prepare(
      "insert into analytics_events (id, event_type, anime_id, episode_id, user_id, created_at) values (?, 'view', ?, ?, ?, ?)"
    ).run(uuid(), ep.anime_id, episodeId, userId, nowIso());
    return true;
  }

  async recordDownload({ episodeId, userId = null, ipHash }) {
    const ep = this.db.prepare('select id, anime_id from episodes where id = ?').get(episodeId);
    if (!ep) return false;
    const ts = nowIso();
    this.db.prepare('update episodes set download_count = download_count + 1 where id = ?').run(episodeId);
    this.db.prepare(
      'insert into download_logs (id, episode_id, user_id, ip_hash, created_at) values (?, ?, ?, ?, ?)'
    ).run(uuid(), episodeId, userId, ipHash, ts);
    this.db.prepare(
      "insert into analytics_events (id, event_type, anime_id, episode_id, user_id, created_at) values (?, 'download', ?, ?, ?, ?)"
    ).run(uuid(), ep.anime_id, episodeId, userId, ts);
    return true;
  }

  async getAdminAnalytics() {
    const animeTotal = this.db.prepare('select count(*) as cnt from anime').get().cnt;
    const seasonsTotal = this.db.prepare('select count(*) as cnt from seasons').get().cnt;
    const episodesTotal = this.db.prepare('select count(*) as cnt from episodes').get().cnt;
    const hindiEpisodesTotal = this.db.prepare('select count(*) as cnt from episodes where is_hindi_dubbed = 1').get().cnt;
    const usersTotal = this.db.prepare('select count(*) as cnt from profiles').get().cnt;
    const viewSum = this.db.prepare('select coalesce(sum(view_count), 0) as total from episodes').get().total;
    const downloadSum = this.db.prepare('select coalesce(sum(download_count), 0) as total from episodes').get().total;

    const liveStreams = await this.listLiveStreams();
    const activeLiveViewers = liveStreams
      .filter((s) => s.status === 'live')
      .reduce((acc, s) => acc + Number(s.viewer_count || 0), 0);

    const topAnime = this.db.prepare(`
      select a.id, a.title, a.slug, a.has_hindi_dub, coalesce(sum(e.view_count), 0) as views, coalesce(sum(e.download_count), 0) as downloads
      from anime a
      left join episodes e on e.anime_id = a.id
      group by a.id
      order by views desc, a.rating desc
      limit 5
    `).all().map((r) => ({ ...r, has_hindi_dub: Boolean(r.has_hindi_dub) }));

    return {
      totals: {
        anime: Number(animeTotal),
        seasons: Number(seasonsTotal),
        episodes: Number(episodesTotal),
        hindi_episodes: Number(hindiEpisodesTotal),
        users: Number(usersTotal),
        video_views: Number(viewSum),
        downloads: Number(downloadSum),
        live_viewers: activeLiveViewers,
      },
      top_anime: topAnime,
    };
  }
}

module.exports = SqliteStore;
