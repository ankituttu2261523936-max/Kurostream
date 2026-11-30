import {
  apiFetch,
  escapeHtml,
  formatRelativeOrSchedule,
  getGuestContinueWatching,
  renderSkeletonPage,
  state,
} from './api.js';
import { renderLiveStreamPlayerHtml } from './player.js';

function animeCardHtml(anime, rank = null) {
  const latestTxt = anime.latest_episode
    ? `S${anime.latest_episode.season_number}·E${anime.latest_episode.episode_number}`
    : `${anime.total_episodes || 0} Eps`;
  return `
    <a href="/anime/${escapeHtml(anime.slug)}" class="anime-card" data-nav="/anime/${escapeHtml(anime.slug)}">
      <div class="anime-poster-wrap">
        <img src="${escapeHtml(anime.poster_url)}" alt="${escapeHtml(anime.title)}" loading="lazy" />
        <div class="card-top-badges">
          ${rank ? `<span class="card-rank">#${rank}</span>` : '<span></span>'}
          ${anime.has_hindi_dub ? '<span class="badge badge-hindi">HINDI</span>' : ''}
        </div>
      </div>
      <div class="card-meta">
        <div class="card-title">${escapeHtml(anime.title)}</div>
        <div class="card-sub">★ ${escapeHtml(anime.rating)} · ${escapeHtml(latestTxt)}</div>
      </div>
    </a>
  `;
}

function episodeCardHtml(ep, isUpcoming = false) {
  const href = isUpcoming ? `/anime/${escapeHtml(ep.anime_slug)}` : `/watch/${escapeHtml(ep.id)}`;
  const pill = isUpcoming
    ? `Airs ${formatRelativeOrSchedule(ep.scheduled_at)}`
    : `S${ep.season_number}·E${ep.episode_number} · ${formatRelativeOrSchedule(ep.published_at)}`;
  return `
    <a href="${href}" class="episode-card" data-nav="${href}">
      <div class="episode-thumb">
        <img src="${escapeHtml(ep.thumbnail_url || ep.anime_poster)}" alt="${escapeHtml(ep.title)}" loading="lazy" />
        <div class="card-top-badges">
          ${isUpcoming ? '<span class="badge badge-upcoming">UPCOMING</span>' : (ep.is_hindi_dubbed ? '<span class="badge badge-hindi">HINDI DUB</span>' : '<span class="badge badge-multi">SUBBED</span>')}
        </div>
        <span class="ep-pill-overlay">${escapeHtml(pill)}</span>
      </div>
      <div class="card-meta">
        <div class="card-title">${escapeHtml(ep.anime_title || 'Anime')} — ${escapeHtml(ep.title)}</div>
        <div class="card-sub">${isUpcoming ? 'Scheduled Premiere' : 'Click to Stream'}</div>
      </div>
    </a>
  `;
}

function continueCardHtml(wp) {
  const pct = Math.min(100, Math.round(((wp.position_seconds || 0) / (wp.duration_seconds || 1440)) * 100));
  return `
    <a href="/watch/${escapeHtml(wp.episode_id)}" class="episode-card" data-nav="/watch/${escapeHtml(wp.episode_id)}">
      <div class="episode-thumb">
        <img src="${escapeHtml(wp.thumbnail_url || wp.anime_poster)}" alt="${escapeHtml(wp.episode_title)}" loading="lazy" />
        <span class="ep-pill-overlay">Resume S${wp.season_number}·E${wp.episode_number} (${pct}%)</span>
        <div class="progress-bar-mini"><div style="width:${pct}%"></div></div>
      </div>
      <div class="card-meta">
        <div class="card-title">${escapeHtml(wp.anime_title)}</div>
        <div class="card-sub">${escapeHtml(wp.episode_title)}</div>
      </div>
    </a>
  `;
}

export async function renderHomePage(root, navigate) {
  root.innerHTML = renderSkeletonPage();
  try {
    const data = await apiFetch('/api/bootstrap');
    state.settings = data.settings || state.settings;
    state.activeLive = data.live?.active || null;
    document.getElementById('header-brand-name').textContent = state.settings.site_name || 'KuroStream';

    const banners = data.banners || [];
    let slideIdx = 0;

    const mergedContinue = (data.continue_watching && data.continue_watching.length)
      ? data.continue_watching
      : getGuestContinueWatching();

    const activeLive = data.live?.active;
    const nextScheduled = data.live?.scheduled?.[0];

    root.innerHTML = `
      ${banners.length ? `
        <section class="hero-section" aria-label="Featured Anime">
          <div id="hero-slide-mount"></div>
          <div class="hero-controls">
            <button type="button" class="icon-btn" id="hero-prev" aria-label="Previous banner">‹</button>
            <div class="hero-dots" id="hero-dots"></div>
            <button type="button" class="icon-btn" id="hero-next" aria-label="Next banner">›</button>
          </div>
        </section>
      ` : ''}

      <section class="section-block" aria-label="Live Anime Now">
        <div class="section-head">
          <h2 class="section-title">
            ${activeLive ? '<span class="badge badge-live">LIVE NOW</span>' : '<span class="badge badge-offline">STREAM OFFLINE</span>'}
            <span>Live Anime Stage</span>
          </h2>
          <a href="/live" class="section-link" data-nav="/live">Open Live Hub →</a>
        </div>
        <div class="live-spotlight ${activeLive ? '' : 'offline'}">
          <div>${renderLiveStreamPlayerHtml(activeLive || nextScheduled)}</div>
          <div class="live-info">
            ${activeLive ? `
              <div><span class="badge badge-live">LIVE</span> <span class="badge badge-multi">${Number(activeLive.viewer_count || 0)} Watching</span></div>
              <h3 style="margin:0; font-size:1.25rem;">${escapeHtml(activeLive.title)}</h3>
              <p class="muted-xs" style="font-size:0.9rem; line-height:1.5;">${escapeHtml(activeLive.description)}</p>
              <div class="hero-cta-row">
                <a href="/live" class="btn btn-primary" data-nav="/live">Watch Live Broadcast</a>
              </div>
            ` : `
              <div><span class="badge badge-offline">NO ACTIVE BROADCAST</span></div>
              <h3 style="margin:0; font-size:1.15rem;">${nextScheduled ? `Next: ${escapeHtml(nextScheduled.title)}` : 'No Live Stream Running Right Now'}</h3>
              <p class="muted-xs" style="font-size:0.88rem;">${nextScheduled ? `Scheduled ${formatRelativeOrSchedule(nextScheduled.scheduled_start)} — ${escapeHtml(nextScheduled.description)}` : 'Admins can start or schedule a live anime event from the Admin Dashboard.'}</p>
              <div class="hero-cta-row">
                <a href="/live" class="btn btn-secondary btn-sm" data-nav="/live">View Live Schedule</a>
              </div>
            `}
          </div>
        </div>
      </section>

      ${mergedContinue.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title">▶ Continue Watching</h2>
          </div>
          <div class="rail-scroll">
            ${mergedContinue.map((wp) => continueCardHtml(wp)).join('')}
          </div>
        </section>
      ` : ''}

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">🔥 Trending Anime</h2>
          <a href="/browse" class="section-link" data-nav="/browse">See All →</a>
        </div>
        ${data.trending?.length
          ? `<div class="rail-scroll">${data.trending.map((a, idx) => animeCardHtml(a, idx + 1)).join('')}</div>`
          : '<div class="empty-state">No trending anime yet.</div>'}
      </section>

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">🇮🇳 Latest Hindi Dubbed Anime</h2>
          <a href="/browse?language=hi" class="section-link" data-nav="/browse?language=hi">All Hindi Dubs →</a>
        </div>
        ${data.hindi_dubbed?.length
          ? `<div class="rail-scroll">${data.hindi_dubbed.map((a) => animeCardHtml(a)).join('')}</div>`
          : '<div class="empty-state">No Hindi dubbed series published yet.</div>'}
      </section>

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">⚡ Recently Uploaded Episodes</h2>
        </div>
        ${data.recent_episodes?.length
          ? `<div class="rail-scroll">${data.recent_episodes.map((ep) => episodeCardHtml(ep, false)).join('')}</div>`
          : '<div class="empty-state">No episodes uploaded yet.</div>'}
      </section>

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">⭐ Popular Anime</h2>
          <a href="/browse" class="section-link" data-nav="/browse">Browse Catalog →</a>
        </div>
        ${data.popular?.length
          ? `<div class="rail-scroll">${data.popular.map((a) => animeCardHtml(a)).join('')}</div>`
          : '<div class="empty-state">No popular series yet.</div>'}
      </section>

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">🗓️ Upcoming Episodes</h2>
        </div>
        ${data.upcoming_episodes?.length
          ? `<div class="rail-scroll">${data.upcoming_episodes.map((ep) => episodeCardHtml(ep, true)).join('')}</div>`
          : '<div class="empty-state">No upcoming episodes scheduled yet.</div>'}
      </section>
    `;

    if (banners.length) {
      const mount = root.querySelector('#hero-slide-mount');
      const dotsEl = root.querySelector('#hero-dots');
      const renderSlide = (idx) => {
        slideIdx = (idx + banners.length) % banners.length;
        const b = banners[slideIdx];
        mount.innerHTML = `
          <div class="hero-slide">
            <img class="hero-bg" src="${escapeHtml(b.image_url)}" alt="${escapeHtml(b.title)}" />
            <div class="hero-scrim"></div>
            <div class="hero-body">
              <span class="badge badge-hindi">${escapeHtml(b.badge_text || 'FEATURED')}</span>
              <h1 class="hero-title">${escapeHtml(b.title)}</h1>
              <p class="hero-subtitle">${escapeHtml(b.subtitle)}</p>
              <div class="hero-cta-row">
                <a href="${escapeHtml(b.cta_link || '/')}" class="btn btn-primary" data-nav="${escapeHtml(b.cta_link || '/')}">${escapeHtml(b.cta_label || 'Watch Now')}</a>
                <a href="/live" class="btn btn-secondary" data-nav="/live">Live Channel</a>
              </div>
            </div>
          </div>
        `;
        dotsEl.innerHTML = banners
          .map((_, i) => `<button type="button" class="hero-dot ${i === slideIdx ? 'active' : ''}" data-dot="${i}" aria-label="Slide ${i + 1}"></button>`)
          .join('');
      };
      renderSlide(0);
      root.querySelector('#hero-prev')?.addEventListener('click', () => renderSlide(slideIdx - 1));
      root.querySelector('#hero-next')?.addEventListener('click', () => renderSlide(slideIdx + 1));
      dotsEl.addEventListener('click', (e) => {
        const dot = e.target.closest('[data-dot]');
        if (dot) renderSlide(Number(dot.dataset.dot));
      });
    }
  } catch (err) {
    root.innerHTML = `
      <div class="empty-state">
        <h3>Failed to load homepage</h3>
        <p>${escapeHtml(err.message)}</p>
        <button type="button" class="btn btn-primary" id="retry-home">Retry</button>
      </div>
    `;
    root.querySelector('#retry-home')?.addEventListener('click', () => navigate('/'));
  }
}

export async function renderBrowsePage(root, queryStr = '') {
  const params = new URLSearchParams(queryStr);
  const filters = {
    q: params.get('q') || '',
    genre: params.get('genre') || '',
    language: params.get('language') || '',
    status: params.get('status') || '',
    page: Number(params.get('page') || 1),
  };

  root.innerHTML = `
    <div class="section-head">
      <h1 class="section-title">🎬 Browse Anime Catalog</h1>
    </div>
    <form class="filter-bar" id="browse-filter-form">
      <input type="search" id="f-q" value="${escapeHtml(filters.q)}" placeholder="Search title, genre, plot..." />
      <select id="f-genre">
        <option value="">All Genres</option>
        ${['Action', 'Cyberpunk', 'Dark Fantasy', 'Fantasy', 'Mecha', 'Sci-Fi', 'Mystery', 'Martial Arts'].map((g) => `<option value="${g}" ${filters.genre === g ? 'selected' : ''}>${g}</option>`).join('')}
      </select>
      <select id="f-lang">
        <option value="">All Languages</option>
        <option value="hi" ${filters.language === 'hi' ? 'selected' : ''}>Hindi Dubbed</option>
        <option value="en" ${filters.language === 'en' ? 'selected' : ''}>English Dubbed</option>
        <option value="ja" ${filters.language === 'ja' ? 'selected' : ''}>Japanese Original</option>
      </select>
      <select id="f-status">
        <option value="">All Status</option>
        <option value="airing" ${filters.status === 'airing' ? 'selected' : ''}>Airing</option>
        <option value="completed" ${filters.status === 'completed' ? 'selected' : ''}>Completed</option>
        <option value="upcoming" ${filters.status === 'upcoming' ? 'selected' : ''}>Upcoming</option>
      </select>
      <button type="submit" class="btn btn-primary btn-sm">Apply</button>
    </form>
    <div id="browse-results"><div class="skeleton" style="height:260px;"></div></div>
  `;

  async function loadResults() {
    const mount = root.querySelector('#browse-results');
    const qs = new URLSearchParams();
    if (filters.q) qs.set('q', filters.q);
    if (filters.genre) qs.set('genre', filters.genre);
    if (filters.language) qs.set('language', filters.language);
    if (filters.status) qs.set('status', filters.status);
    qs.set('page', String(filters.page));
    qs.set('limit', '12');

    try {
      const data = await apiFetch(`/api/anime?${qs.toString()}`);
      if (!data.items.length) {
        mount.innerHTML = '<div class="empty-state">No anime matched your filters. Try clearing your search.</div>';
        return;
      }
      mount.innerHTML = `
        <div class="grid-catalog">${data.items.map((a) => animeCardHtml(a)).join('')}</div>
        <div class="pagination-bar">
          <button type="button" class="btn btn-secondary btn-sm" id="pg-prev" ${data.pagination.page <= 1 ? 'disabled' : ''}>← Prev</button>
          <span class="muted-xs">Page ${data.pagination.page} of ${data.pagination.total_pages} (${data.pagination.total} titles)</span>
          <button type="button" class="btn btn-secondary btn-sm" id="pg-next" ${data.pagination.page >= data.pagination.total_pages ? 'disabled' : ''}>Next →</button>
        </div>
      `;
      mount.querySelector('#pg-prev')?.addEventListener('click', () => {
        filters.page = Math.max(1, filters.page - 1);
        loadResults();
      });
      mount.querySelector('#pg-next')?.addEventListener('click', () => {
        filters.page += 1;
        loadResults();
      });
    } catch (err) {
      mount.innerHTML = `<div class="empty-state">Error: ${escapeHtml(err.message)}</div>`;
    }
  }

  root.querySelector('#browse-filter-form').addEventListener('submit', (e) => {
    e.preventDefault();
    filters.q = root.querySelector('#f-q').value.trim();
    filters.genre = root.querySelector('#f-genre').value;
    filters.language = root.querySelector('#f-lang').value;
    filters.status = root.querySelector('#f-status').value;
    filters.page = 1;
    loadResults();
  });

  await loadResults();
}
