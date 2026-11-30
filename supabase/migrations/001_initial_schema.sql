-- 001_initial_schema.sql
-- KuroStream Live Anime & Hindi Dubbed Streaming Platform Schema

create extension if not exists pgcrypto;

create table if not exists public.site_settings (
  id text primary key default 'default',
  site_name text not null default 'KuroStream',
  tagline text not null default 'Live Anime Premieres & Hindi Dubbed Streaming',
  primary_language text not null default 'hi',
  demo_mode boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  display_name text not null,
  password_hash text,
  role text not null default 'viewer' check (role in ('viewer', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.anime (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  alt_title text default '',
  synopsis text not null,
  genres jsonb not null default '[]'::jsonb,
  studio text not null default '',
  release_year integer not null default 2026,
  rating numeric(3,1) not null default 8.5,
  status text not null default 'airing' check (status in ('airing', 'completed', 'upcoming')),
  poster_url text not null default '',
  banner_url text not null default '',
  has_hindi_dub boolean not null default false,
  has_english_dub boolean not null default false,
  has_japanese_audio boolean not null default true,
  is_trending boolean not null default false,
  trending_order integer not null default 100,
  is_popular boolean not null default false,
  popular_order integer not null default 100,
  is_published boolean not null default true,
  rights_owner text not null default '',
  license_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid not null references public.anime(id) on delete cascade,
  season_number integer not null check (season_number > 0),
  title text not null,
  synopsis text default '',
  release_year integer not null default 2026,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (anime_id, season_number)
);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid not null references public.anime(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  episode_number integer not null check (episode_number > 0),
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
  subtitles_json jsonb not null default '{}'::jsonb,
  is_hindi_dubbed boolean not null default false,
  release_status text not null default 'released' check (release_status in ('released', 'upcoming')),
  scheduled_at timestamptz,
  published_at timestamptz default now(),
  rights_verified boolean not null default false,
  download_enabled boolean not null default false,
  download_url text default '',
  view_count integer not null default 0,
  download_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, episode_number)
);

create table if not exists public.hero_banners (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid references public.anime(id) on delete set null,
  title text not null,
  subtitle text not null default '',
  badge_text text not null default 'FEATURED PREMIERE',
  cta_label text not null default 'Watch Now',
  cta_link text not null default '/',
  image_url text not null,
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.live_streams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  thumbnail_url text default '',
  source_type text not null default 'hls' check (source_type in ('hls', 'mp4', 'youtube_live')),
  stream_url text default '',
  youtube_video_id text default '',
  embed_authorized boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  scheduled_start timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  viewer_count integer not null default 0,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.watch_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  episode_id uuid not null references public.episodes(id) on delete cascade,
  anime_id uuid not null references public.anime(id) on delete cascade,
  position_seconds integer not null default 0,
  duration_seconds integer not null default 1440,
  audio_language text not null default 'hi' check (audio_language in ('hi', 'en', 'ja')),
  subtitle_language text not null default 'en' check (subtitle_language in ('off', 'hi', 'en', 'ja')),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, episode_id)
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('view', 'download', 'live_join')),
  anime_id uuid references public.anime(id) on delete set null,
  episode_id uuid references public.episodes(id) on delete set null,
  live_stream_id uuid references public.live_streams(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.live_heartbeats (
  session_key text primary key,
  live_stream_id uuid not null references public.live_streams(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

create table if not exists public.download_logs (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_anime_slug on public.anime(slug);
create index if not exists idx_anime_trending on public.anime(is_trending, trending_order);
create index if not exists idx_anime_hindi on public.anime(has_hindi_dub, is_published);
create index if not exists idx_seasons_anime on public.seasons(anime_id, season_number);
create index if not exists idx_episodes_season on public.episodes(season_id, episode_number);
create index if not exists idx_episodes_release on public.episodes(release_status, published_at desc, scheduled_at asc);
create index if not exists idx_live_status on public.live_streams(status, is_featured, scheduled_start);
create index if not exists idx_progress_user on public.watch_progress(user_id, updated_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_anime_updated on public.anime;
create trigger trg_anime_updated before update on public.anime for each row execute function public.touch_updated_at();

drop trigger if exists trg_seasons_updated on public.seasons;
create trigger trg_seasons_updated before update on public.seasons for each row execute function public.touch_updated_at();

drop trigger if exists trg_episodes_updated on public.episodes;
create trigger trg_episodes_updated before update on public.episodes for each row execute function public.touch_updated_at();

drop trigger if exists trg_banners_updated on public.hero_banners;
create trigger trg_banners_updated before update on public.hero_banners for each row execute function public.touch_updated_at();

drop trigger if exists trg_live_updated on public.live_streams;
create trigger trg_live_updated before update on public.live_streams for each row execute function public.touch_updated_at();
