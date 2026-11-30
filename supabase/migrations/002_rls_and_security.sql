-- 002_rls_and_security.sql
-- Row-Level Security Policies & Private Media Storage Rules

alter table public.site_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.anime enable row level security;
alter table public.seasons enable row level security;
alter table public.episodes enable row level security;
alter table public.hero_banners enable row level security;
alter table public.live_streams enable row level security;
alter table public.watch_progress enable row level security;
alter table public.analytics_events enable row level security;
alter table public.live_heartbeats enable row level security;
alter table public.download_logs enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Public read access for published catalog
create policy "Public read site settings" on public.site_settings
  for select using (true);

create policy "Admin update site settings" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Users read own profile or admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

create policy "Users update own display_name" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

create policy "Public read published anime" on public.anime
  for select using (is_published = true or public.is_admin());

create policy "Admin manage anime" on public.anime
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read seasons of published anime" on public.seasons
  for select using (
    exists (select 1 from public.anime a where a.id = seasons.anime_id and a.is_published = true)
    or public.is_admin()
  );

create policy "Admin manage seasons" on public.seasons
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read episodes of published anime" on public.episodes
  for select using (
    exists (select 1 from public.anime a where a.id = episodes.anime_id and a.is_published = true)
    or public.is_admin()
  );

create policy "Admin manage episodes" on public.episodes
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read active hero banners" on public.hero_banners
  for select using (is_active = true or public.is_admin());

create policy "Admin manage hero banners" on public.hero_banners
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read live streams" on public.live_streams
  for select using (true);

create policy "Admin manage live streams" on public.live_streams
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Users manage own watch progress" on public.watch_progress
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

create policy "Admin read analytics" on public.analytics_events
  for select using (public.is_admin());

create policy "Insert analytics via authenticated or server" on public.analytics_events
  for insert with check (true);

create policy "Admin read download logs" on public.download_logs
  for select using (public.is_admin());

-- Storage bucket policies (private bucket for authorized signed downloads/streams)
insert into storage.buckets (id, name, public)
values ('anime-media', 'anime-media', false)
on conflict (id) do nothing;

create policy "Admin upload and manage anime media" on storage.objects
  for all to authenticated
  using (bucket_id = 'anime-media' and public.is_admin())
  with check (bucket_id = 'anime-media' and public.is_admin());
