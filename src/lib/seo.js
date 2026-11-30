'use strict';

const config = require('../config/env');
const { escapeHtml } = require('./security');

async function buildSeoMeta(pathname, db) {
  const settings = await db.getSiteSettings();
  const siteName = settings?.site_name || config.siteName;
  let title = `${siteName} — Live Anime & Hindi Dubbed Streaming`;
  let description = settings?.tagline || 'Watch live anime premieres, trending series, Hindi dubbed episodes, and upcoming releases on KuroStream.';
  let image = `${config.publicSiteUrl}/media/banners/crimson-blade-banner.svg`;
  let canonical = `${config.publicSiteUrl}${pathname}`;
  let jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: config.publicSiteUrl,
    description,
  };

  if (pathname.startsWith('/anime/')) {
    const slug = pathname.replace('/anime/', '').split('/')[0];
    const anime = await db.getAnimeBySlugOrId(slug, false);
    if (anime) {
      title = `${anime.title} — Stream in Hindi, English & Japanese | ${siteName}`;
      description = anime.synopsis.slice(0, 160);
      image = anime.banner_url.startsWith('http') ? anime.banner_url : `${config.publicSiteUrl}${anime.banner_url}`;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'TVSeries',
        name: anime.title,
        description,
        numberOfSeasons: anime.total_seasons,
        numberOfEpisodes: anime.total_episodes,
        image,
      };
    }
  } else if (pathname.startsWith('/watch/')) {
    const epId = pathname.replace('/watch/', '').split('/')[0];
    const ep = await db.getEpisodeById(epId);
    if (ep) {
      title = `${ep.anime_title} S${ep.season_number}E${ep.episode_number}: ${ep.title} | ${siteName}`;
      description = ep.description || `Watch ${ep.anime_title} Episode ${ep.episode_number} in Hindi, English, or Japanese on ${siteName}.`;
      const imgPath = ep.thumbnail_url || ep.anime_banner || '/media/banners/crimson-blade-banner.svg';
      image = imgPath.startsWith('http') ? imgPath : `${config.publicSiteUrl}${imgPath}`;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: title,
        description,
        thumbnailUrl: image,
        duration: `PT${Math.max(1, Math.round(ep.duration_seconds / 60))}M`,
      };
    }
  } else if (pathname === '/live') {
    title = `LIVE NOW — Anime Premieres & Watch Parties | ${siteName}`;
    description = `Watch live anime broadcasts, Hindi simulcasts, and scheduled premiere events on ${siteName}.`;
  } else if (pathname === '/admin') {
    title = `Admin Dashboard | ${siteName}`;
    description = `Manage anime catalog, seasons, episodes, live streams, banners, and analytics on ${siteName}.`;
  }

  return { siteName, title, description, image, canonical, jsonLd };
}

function injectSeoIntoHtml(htmlTemplate, meta) {
  const tags = `
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <link rel="canonical" href="${escapeHtml(meta.canonical)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${escapeHtml(meta.siteName)}" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:image" content="${escapeHtml(meta.image)}" />
    <meta property="og:url" content="${escapeHtml(meta.canonical)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    <meta name="twitter:image" content="${escapeHtml(meta.image)}" />
    <script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>
  `;
  return htmlTemplate.replace('<!--SEO_META-->', tags);
}

async function generateSitemapXml(db) {
  const catalog = await db.listAnime({ includeUnpublished: false, limit: 100 });
  const urls = [
    `${config.publicSiteUrl}/`,
    `${config.publicSiteUrl}/live`,
    `${config.publicSiteUrl}/browse`,
  ];
  for (const anime of catalog.items) {
    urls.push(`${config.publicSiteUrl}/anime/${anime.slug}`);
  }
  const itemsXml = urls
    .map((u) => `  <url><loc>${escapeHtml(u)}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itemsXml}\n</urlset>`;
}

function generateRobotsTxt() {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin/\nSitemap: ${config.publicSiteUrl}/sitemap.xml\n`;
}

module.exports = {
  buildSeoMeta,
  injectSeoIntoHtml,
  generateSitemapXml,
  generateRobotsTxt,
};
