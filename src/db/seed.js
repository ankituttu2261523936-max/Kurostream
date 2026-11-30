'use strict';

const config = require('../config/env');
const { getDb } = require('./client');
const { ensureDemoAssets } = require('./demo-assets');

async function seedIfNeeded(dbInstance = getDb()) {
  ensureDemoAssets(config.publicDir);

  if (config.demoMode) {
    await dbInstance.registerUser({
      email: config.demoAccounts.adminEmail,
      password: config.demoAccounts.adminPassword,
      displayName: 'KuroStream Admin',
      role: 'admin',
    }).catch(() => {});

    await dbInstance.registerUser({
      email: config.demoAccounts.userEmail,
      password: config.demoAccounts.userPassword,
      displayName: 'Aarav Senpai',
      role: 'viewer',
    }).catch(() => {});
  }

  const existingAnime = await dbInstance.listAnime({ includeUnpublished: true, limit: 1 });
  if (existingAnime.items.length > 0) {
    return { seeded: false, message: 'Catalog already populated.' };
  }

  const now = Date.now();
  const hoursFromNow = (h) => new Date(now + h * 3600 * 1000).toISOString();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();

  const demoCatalog = [
    {
      anime: {
        slug: 'crimson-blade-eclipse',
        title: 'Crimson Blade: Eclipse',
        alt_title: 'Akatsuki no Yaiba: Shoku',
        synopsis: 'When an astral eclipse shatters the sky barrier above Kyoto-9, shrine swordsman Renji awakens the Crimson Blade to stop the Hollow Sovereign.',
        genres: ['Action', 'Dark Fantasy', 'Supernatural'],
        studio: 'Studio Kurogane',
        release_year: 2026,
        rating: 9.3,
        status: 'airing',
        poster_url: '/media/posters/crimson-blade.svg',
        banner_url: '/media/banners/crimson-blade-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: true,
        trending_order: 1,
        is_popular: true,
        popular_order: 1,
        is_published: true,
        rights_owner: 'KuroStream Originals',
        license_note: 'Authorized demo catalog — royalty-free showcase',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Blood Moon Rising',
          synopsis: 'Renji enters the astral frontline.',
          release_year: 2025,
          episodes: [
            {
              episode_number: 1,
              title: 'Oath of the Red Horizon',
              description: 'The first astral rift tears open over Shibuya Ward.',
              duration_seconds: 1420,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(96),
              rights_verified: true,
              download_enabled: true,
            },
            {
              episode_number: 2,
              title: 'Steel Beneath the Shrine',
              description: 'Renji unlocks multi-blade resonance during a night ambush.',
              duration_seconds: 1455,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(48),
              rights_verified: true,
              download_enabled: true,
            },
            {
              episode_number: 3,
              title: 'Eclipse Vanguard (Premiere)',
              description: 'The Crimson Corps confronts the Gatekeeper in Hindi, English, and Japanese.',
              duration_seconds: 1490,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(4),
              rights_verified: true,
              download_enabled: true,
            },
            {
              episode_number: 4,
              title: 'Ashes of Sector Zero',
              description: 'Upcoming simulcast episode airing live soon.',
              duration_seconds: 1460,
              is_hindi_dubbed: true,
              release_status: 'upcoming',
              scheduled_at: hoursFromNow(18),
              rights_verified: true,
              download_enabled: false,
            },
          ],
        },
        {
          season_number: 2,
          title: 'Season 2: Sovereign Arc (Preview)',
          synopsis: 'The battle shifts beyond the astral seal.',
          release_year: 2026,
          episodes: [
            {
              episode_number: 1,
              title: 'Ember Awakening',
              description: 'Upcoming season 2 premiere event.',
              duration_seconds: 1500,
              is_hindi_dubbed: true,
              release_status: 'upcoming',
              scheduled_at: hoursFromNow(72),
              rights_verified: true,
              download_enabled: false,
            },
          ],
        },
      ],
    },
    {
      anime: {
        slug: 'neon-ronin-2099',
        title: 'Neon Ronin 2099',
        alt_title: 'Kairo no Samurai',
        synopsis: 'In rain-soaked Neo-Osaka, an augmented ex-courier discovers encrypted memories hidden inside a rogue katana AI.',
        genres: ['Cyberpunk', 'Sci-Fi', 'Action'],
        studio: 'Aetherworks Animation',
        release_year: 2026,
        rating: 9.0,
        status: 'airing',
        poster_url: '/media/posters/neon-ronin.svg',
        banner_url: '/media/banners/neon-ronin-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: true,
        trending_order: 2,
        is_popular: true,
        popular_order: 2,
        is_published: true,
        rights_owner: 'Aetherworks Demo',
        license_note: 'Authorized multi-audio demo stream',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Chrome Rain',
          release_year: 2026,
          episodes: [
            {
              episode_number: 1,
              title: 'Ghost Frequency',
              description: 'Kairo intercepts an encrypted orbital broadcast.',
              duration_seconds: 1410,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(36),
              rights_verified: true,
              download_enabled: true,
            },
            {
              episode_number: 2,
              title: 'Circuit of Shadows',
              description: 'High-speed maglev duel across District 14.',
              duration_seconds: 1430,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(8),
              rights_verified: true,
              download_enabled: false,
            },
          ],
        },
      ],
    },
    {
      anime: {
        slug: 'astral-shrine-chronicles',
        title: 'Astral Shrine Chronicles',
        alt_title: 'Seishin no Yashiro',
        synopsis: 'Two twin shrine keepers map drifting star-spirits across forgotten mountain sanctuaries before winter solstice.',
        genres: ['Fantasy', 'Mystery', 'Adventure'],
        studio: 'Lumen Bell Studio',
        release_year: 2025,
        rating: 8.8,
        status: 'completed',
        poster_url: '/media/posters/astral-shrine.svg',
        banner_url: '/media/banners/astral-shrine-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: true,
        trending_order: 3,
        is_popular: true,
        popular_order: 3,
        is_published: true,
        rights_owner: 'KuroStream Originals',
        license_note: 'Authorized Hindi Dub & Subtitle distribution',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Celestial Lanterns',
          release_year: 2025,
          episodes: [
            {
              episode_number: 1,
              title: 'Lanterns in the Mist',
              description: 'Hana hears the chimes of the lost observatory.',
              duration_seconds: 1380,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(120),
              rights_verified: true,
              download_enabled: true,
            },
            {
              episode_number: 2,
              title: 'Mirror of Starlight',
              description: 'The twin seals align beneath the eclipse.',
              duration_seconds: 1400,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(20),
              rights_verified: true,
              download_enabled: true,
            },
          ],
        },
      ],
    },
    {
      anime: {
        slug: 'skyward-mecha-horizon',
        title: 'Skyward Mecha: Horizon',
        alt_title: 'Sora no Kikou',
        synopsis: 'Orbital cadet pilots launch custom-forged exo-frames to reclaim floating sky-archipelagos.',
        genres: ['Mecha', 'Action', 'Sci-Fi'],
        studio: 'Valkyrie Frame Works',
        release_year: 2026,
        rating: 8.7,
        status: 'airing',
        poster_url: '/media/posters/skyward-mecha.svg',
        banner_url: '/media/banners/skyward-mecha-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: true,
        trending_order: 4,
        is_popular: true,
        popular_order: 4,
        is_published: true,
        rights_owner: 'KuroStream Demo',
        license_note: 'Authorized stream & subtitle test asset',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Cloudbreak',
          release_year: 2026,
          episodes: [
            {
              episode_number: 1,
              title: 'Ignition at 40,000 Feet',
              description: 'Squadron 7 executes an emergency carrier launch.',
              duration_seconds: 1440,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(12),
              rights_verified: true,
              download_enabled: true,
            },
          ],
        },
      ],
    },
    {
      anime: {
        slug: 'shadow-lotus-academy',
        title: 'Shadow Lotus Academy',
        alt_title: 'Kage Hasu Gakuen',
        synopsis: 'A hidden martial arts academy trains elemental duelists for the Grand Midnight Tournament.',
        genres: ['Action', 'Martial Arts', 'School'],
        studio: 'Jade Scroll Studio',
        release_year: 2026,
        rating: 8.6,
        status: 'upcoming',
        poster_url: '/media/posters/shadow-lotus.svg',
        banner_url: '/media/banners/shadow-lotus-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: false,
        trending_order: 10,
        is_popular: true,
        popular_order: 5,
        is_published: true,
        rights_owner: 'KuroStream Demo',
        license_note: 'Upcoming premiere schedule showcase',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Entrance Trials',
          release_year: 2026,
          episodes: [
            {
              episode_number: 1,
              title: 'The Black Lotus Gate',
              description: 'First-year challengers arrive at the misty courtyard.',
              duration_seconds: 1440,
              is_hindi_dubbed: true,
              release_status: 'upcoming',
              scheduled_at: hoursFromNow(36),
              rights_verified: false,
              download_enabled: false,
            },
          ],
        },
      ],
    },
    {
      anime: {
        slug: 'starlight-alchemist',
        title: 'Starlight Alchemist',
        alt_title: 'Hoshikage Renkin',
        synopsis: 'An apprentice potion-crafter travels by night train brewing remedies out of captured constellations.',
        genres: ['Fantasy', 'Slice of Life', 'Adventure'],
        studio: 'Amber Lantern',
        release_year: 2025,
        rating: 8.9,
        status: 'completed',
        poster_url: '/media/posters/starlight-alchemist.svg',
        banner_url: '/media/banners/starlight-alchemist-banner.svg',
        has_hindi_dub: true,
        has_english_dub: true,
        has_japanese_audio: true,
        is_trending: false,
        trending_order: 15,
        is_popular: true,
        popular_order: 6,
        is_published: true,
        rights_owner: 'KuroStream Demo',
        license_note: 'Authorized sample catalog',
      },
      seasons: [
        {
          season_number: 1,
          title: 'Season 1: Midnight Express',
          release_year: 2025,
          episodes: [
            {
              episode_number: 1,
              title: 'Elixir of Dawn',
              description: 'Boarding the Comet Line with a satchel of star-shards.',
              duration_seconds: 1390,
              is_hindi_dubbed: true,
              release_status: 'released',
              published_at: hoursAgo(60),
              rights_verified: true,
              download_enabled: true,
            },
          ],
        },
      ],
    },
  ];

  const createdAnimeMap = new Map();
  let firstReleasedEp = null;

  for (const entry of demoCatalog) {
    const createdAnime = await dbInstance.createAnime(entry.anime);
    createdAnimeMap.set(createdAnime.slug, createdAnime);

    for (const s of entry.seasons) {
      const createdSeason = await dbInstance.createSeason({
        anime_id: createdAnime.id,
        season_number: s.season_number,
        title: s.title,
        synopsis: s.synopsis || '',
        release_year: s.release_year,
      });

      for (const ep of s.episodes) {
        const createdEp = await dbInstance.createEpisode({
          anime_id: createdAnime.id,
          season_id: createdSeason.id,
          episode_number: ep.episode_number,
          title: ep.title,
          description: ep.description,
          duration_seconds: ep.duration_seconds,
          thumbnail_url: entry.anime.banner_url,
          stream_type: 'demo',
          stream_url: '',
          hls_url: '',
          hindi_audio_url: '',
          english_audio_url: '',
          japanese_audio_url: '',
          subtitles_json: {
            hi: '/media/subtitles/demo-hi.vtt',
            en: '/media/subtitles/demo-en.vtt',
            ja: '/media/subtitles/demo-ja.vtt',
          },
          is_hindi_dubbed: ep.is_hindi_dubbed,
          release_status: ep.release_status,
          scheduled_at: ep.scheduled_at || null,
          published_at: ep.published_at || null,
          rights_verified: ep.rights_verified,
          download_enabled: ep.download_enabled,
          download_url: '',
        });
        if (!firstReleasedEp && ep.release_status === 'released') {
          firstReleasedEp = createdEp;
        }
      }
    }
  }

  // Hero Banners
  const crimson = createdAnimeMap.get('crimson-blade-eclipse');
  const neon = createdAnimeMap.get('neon-ronin-2099');
  const astral = createdAnimeMap.get('astral-shrine-chronicles');

  await dbInstance.createBanner({
    anime_id: crimson?.id || null,
    title: 'Crimson Blade: Eclipse',
    subtitle: 'Hindi Dubbed Episode 3 Out Now — Stream in Hindi, English & Japanese with Multi-Subs',
    badge_text: 'HINDI DUB PREMIERE',
    cta_label: 'Watch Now',
    cta_link: `/anime/${crimson.slug}`,
    image_url: '/media/banners/crimson-blade-banner.svg',
    sort_order: 1,
    is_active: true,
  });

  await dbInstance.createBanner({
    anime_id: neon?.id || null,
    title: 'Neon Ronin 2099',
    subtitle: 'High-Octane Cyberpunk Action in Neo-Osaka — Weekly Simulcast in Hindi & Japanese',
    badge_text: 'TRENDING #2',
    cta_label: 'Explore Episodes',
    cta_link: `/anime/${neon.slug}`,
    image_url: '/media/banners/neon-ronin-banner.svg',
    sort_order: 2,
    is_active: true,
  });

  await dbInstance.createBanner({
    anime_id: astral?.id || null,
    title: 'Astral Shrine Chronicles',
    subtitle: 'Complete Season 1 Now Available for Authorized Offline Sub & Stream Playback',
    badge_text: 'FAN FAVORITE',
    cta_label: 'Start Season 1',
    cta_link: `/anime/${astral.slug}`,
    image_url: '/media/banners/astral-shrine-banner.svg',
    sort_order: 3,
    is_active: true,
  });

  // Live Streams (1 Live Now + 2 Scheduled Events)
  await dbInstance.createLiveStream({
    title: 'Crimson Blade: Eclipse — Hindi Dub Launch Marathon & Live Q&A Stage',
    description: '24/7 Official KuroStream Demo Premiere Broadcast featuring multi-audio showcase and live schedule updates.',
    thumbnail_url: '/media/banners/crimson-blade-banner.svg',
    source_type: 'hls',
    stream_url: '',
    youtube_video_id: '',
    embed_authorized: true,
    status: 'live',
    scheduled_start: hoursAgo(1),
    is_featured: true,
  });

  await dbInstance.createLiveStream({
    title: 'Neon Ronin 2099 — Episode 3 Live Watch Party (Hindi Simulcast)',
    description: 'Join the synchronized simulcast stream as Kairo infiltrates the Neo-Osaka Orbital Tower.',
    thumbnail_url: '/media/banners/neon-ronin-banner.svg',
    source_type: 'mp4',
    stream_url: '',
    youtube_video_id: '',
    embed_authorized: false,
    status: 'scheduled',
    scheduled_start: hoursFromNow(6),
    is_featured: false,
  });

  await dbInstance.createLiveStream({
    title: 'KuroStream Winter 2026 Anime Lineup Showcase',
    description: 'Official trailer reel and Hindi dub release calendar reveal for upcoming original series.',
    thumbnail_url: '/media/banners/skyward-mecha-banner.svg',
    source_type: 'youtube_live',
    stream_url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    youtube_video_id: 'jfKfPfyJRdk',
    embed_authorized: true,
    status: 'scheduled',
    scheduled_start: hoursFromNow(28),
    is_featured: false,
  });

  // Seed initial watch progress for demo viewer so Continue Watching works on login
  if (firstReleasedEp && config.demoMode) {
    const authRes = await dbInstance.authenticateUser({
      email: config.demoAccounts.userEmail,
      password: config.demoAccounts.userPassword,
    });
    if (authRes.user) {
      await dbInstance.saveWatchProgress({
        userId: authRes.user.id,
        episodeId: firstReleasedEp.id,
        positionSeconds: 425,
        durationSeconds: firstReleasedEp.duration_seconds,
        audioLanguage: 'hi',
        subtitleLanguage: 'en',
        completed: false,
      });
    }
  }

  return { seeded: true, message: 'Demo anime catalog seeded successfully.' };
}

if (require.main === module) {
  seedIfNeeded()
    .then((res) => {
      console.log(res.message);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedIfNeeded };
