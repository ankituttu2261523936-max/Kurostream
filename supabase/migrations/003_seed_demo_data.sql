-- 003_seed_demo_data.sql
-- Fictional Original Demo Anime Catalog (Safe placeholder content for testing)

insert into public.site_settings (id, site_name, tagline, primary_language, demo_mode)
values ('default', 'KuroStream', 'Live Anime Premieres & Hindi Dubbed Streaming', 'hi', true)
on conflict (id) do nothing;

with a1 as (
  insert into public.anime (
    slug, title, alt_title, synopsis, genres, studio, release_year, rating, status,
    poster_url, banner_url, has_hindi_dub, has_english_dub, has_japanese_audio,
    is_trending, trending_order, is_popular, popular_order, is_published,
    rights_owner, license_note
  ) values (
    'crimson-blade-eclipse',
    'Crimson Blade: Eclipse',
    'Akatsuki no Yaiba: Shoku',
    'When a fractured moon unleashes astral storms over Kyoto-9, a young shrine guardian awakens the Crimson Blade to defend the barrier between worlds.',
    '["Action", "Dark Fantasy", "Supernatural"]'::jsonb,
    'Studio Kurogane (Fictional Demo)',
    2026, 9.2, 'airing',
    '/media/posters/crimson-blade.svg', '/media/banners/crimson-blade-banner.svg',
    true, true, true, true, 1, true, 1, true,
    'KuroStream Original Demo License', 'Royalty-free fictional demo series authorized for local platform testing'
  ) on conflict (slug) do update set title = excluded.title returning id
),
a2 as (
  insert into public.anime (
    slug, title, alt_title, synopsis, genres, studio, release_year, rating, status,
    poster_url, banner_url, has_hindi_dub, has_english_dub, has_japanese_audio,
    is_trending, trending_order, is_popular, popular_order, is_published,
    rights_owner, license_note
  ) values (
    'neon-ronin-2099',
    'Neon Ronin 2099',
    'Kairo no Samurai',
    'In the rain-drenched megacity of Neo-Osaka, an ex-cybernetic courier uncovers a memory vault that could rewrite humanity.',
    '["Cyberpunk", "Sci-Fi", "Action"]'::jsonb,
    'Aetherworks Animation (Fictional Demo)',
    2026, 8.9, 'airing',
    '/media/posters/neon-ronin.svg', '/media/banners/neon-ronin-banner.svg',
    true, true, true, true, 2, true, 2, true,
    'KuroStream Original Demo License', 'Authorized Hindi/English/Japanese demo showcase'
  ) on conflict (slug) do update set title = excluded.title returning id
)
insert into public.hero_banners (anime_id, title, subtitle, badge_text, cta_label, cta_link, image_url, sort_order, is_active)
select a1.id, 'Crimson Blade: Eclipse', 'New Hindi Dubbed Episodes Streaming Live Every Week — Dual & Multi-Audio Ready', 'HINDI DUB PREMIERE', 'Watch Episode 1', '/anime/crimson-blade-eclipse', '/media/banners/crimson-blade-banner.svg', 1, true from a1
where not exists (select 1 from public.hero_banners where title = 'Crimson Blade: Eclipse');
