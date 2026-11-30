# KuroStream — Live Anime & Hindi Dubbed Streaming Platform

A full-stack, mobile-first Live Anime & Hindi Dubbed streaming platform built with zero external runtime dependencies on Node.js (`>=22`, tested on `v26.13.1`), featuring Supabase PostgreSQL + Auth + Storage integration, automatic local SQLite Demo Mode, an interactive multi-language video player, authorized downloads, live stream controls, SEO/sitemap generation, and a responsive Admin Console.

## Key Features

- **Cinematic Anime Homepage**: Animated intro splash screen, admin-controlled featured hero banner carousel, LIVE NOW showcase, Continue Watching, Trending Anime, Latest Hindi Dubbed Anime, Recently Uploaded Episodes, Popular Anime, and Upcoming Episodes.
- **Live Anime Broadcast Center (`/live`)**: Supports HLS (`.m3u8`), MP4, and admin-authorized YouTube Live embeds (`youtube-nocookie.com`). Displays the pulsing `LIVE` badge **only** when a broadcast is confirmed `live`, tracks live viewers via heartbeats, and lists scheduled live events.
- **Smart Episode & Multi-Language System (`/anime/:slug` & `/watch/:episodeId`)**: Automatically orders seasons (`season_number ASC`) and episodes (`episode_number ASC`), computes total episodes per season and latest episode per series, switches Hindi/English/Japanese audio tracks while preserving timestamp, renders WebVTT subtitles (`.vtt`), syncs watch progress, and supports fullscreen & playback speed.
- **Authorized Download System (`/api/download/:episodeId`)**: Enforces authenticated access AND `rights_verified = true` + `download_enabled = true` before streaming media or authorized subtitle bundles, logging downloads in `download_logs`.
- **Mobile-First Admin Console (`/admin`)**: Protected server-side by Admin role verification. Manage analytics & platform settings, create/start/end/schedule live streams, upload MP4/WebM/M3U8/VTT/images, manage anime/seasons/episodes, publish upcoming episodes, and configure homepage banners.
- **Supabase + Local Demo Mode**: Connects directly to Supabase PostgreSQL (PostgREST), GoTrue Auth, and Storage when env keys are set, or automatically runs in persistent local SQLite (`node:sqlite`) Demo Mode with fictional original anime data.

## Quick Start (Port 5004)

```bash
# 1. Copy environment variables (optional — Demo Mode works out of the box)
cp .env.example .env.local

# 2. Start server on http://localhost:5004
node src/server.js
```

Open `http://localhost:5004` in your phone or desktop browser.

### Demo Mode Credentials (when `DEMO_MODE=true`)

- **Admin**: `admin@kurostream.local` / `KuroAdmin!2026`
- **Viewer**: `viewer@kurostream.local` / `ViewerPass!2026`

> Disable Demo Mode (`DEMO_MODE=false`) and set a strong `SESSION_SECRET` before deploying to production.

## Supabase Setup & Migrations

1. Create a new Supabase project.
2. Open the Supabase **SQL Editor** and run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_and_security.sql`
   - `supabase/migrations/003_seed_demo_data.sql` (optional demo catalog)
3. Set environment variables in `.env.local` (never commit `.env.local`):
   ```env
   PORT=5004
   PUBLIC_SITE_URL=https://your-domain.com
   DEMO_MODE=false
   SESSION_SECRET=<64-char-random-hex>
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_STORAGE_BUCKET=anime-media
   ```
4. Promote your admin account in Supabase SQL:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

## Testing

Run the full 6-phase integration & security test suite:

```bash
node tests/run-all.js
```

## Production Deployment

- **Docker**:
  ```bash
  docker build -t kurostream .
  docker run -p 5004:5004 --env-file .env.local kurostream
  ```
- **Vercel / Node Hosting**: Included `vercel.json` routes traffic to `src/server.js`. Set all `SUPABASE_*`, `SESSION_SECRET`, `DEMO_MODE=false`, and `PUBLIC_SITE_URL` environment variables in your hosting dashboard.
