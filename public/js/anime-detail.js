import {
  apiFetch,
  escapeHtml,
  formatDuration,
  formatRelativeOrSchedule,
  renderSkeletonPage,
  showToast,
  state,
} from './api.js';
import { mountEpisodePlayer } from './player.js';

export async function renderAnimeDetailPage(root, slug) {
  root.innerHTML = renderSkeletonPage();
  try {
    const { anime } = await apiFetch(`/api/anime/${encodeURIComponent(slug)}`);
    const seasons = anime.seasons || [];
    let activeSeasonIdx = 0;

    const firstReleased = seasons
      .flatMap((s) => s.episodes || [])
      .find((e) => e.release_status === 'released');

    root.innerHTML = `
      <section class="hero-section" style="min-height: 320px;">
        <div class="hero-slide" style="min-height: 320px;">
          <img class="hero-bg" src="${escapeHtml(anime.banner_url || anime.poster_url)}" alt="${escapeHtml(anime.title)}" />
          <div class="hero-scrim"></div>
          <div class="hero-body">
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              ${anime.has_hindi_dub ? '<span class="badge badge-hindi">HINDI DUB</span>' : ''}
              ${anime.has_english_dub ? '<span class="badge badge-multi">ENGLISH</span>' : ''}
              ${anime.has_japanese_audio ? '<span class="badge badge-multi">JAPANESE</span>' : ''}
              <span class="badge badge-offline">${escapeHtml(anime.status)}</span>
            </div>
            <h1 class="hero-title">${escapeHtml(anime.title)}</h1>
            <p class="hero-subtitle">${escapeHtml(anime.synopsis)}</p>
            <p class="muted-xs" style="margin-bottom:14px;">
              ★ ${escapeHtml(anime.rating)} · ${escapeHtml(anime.studio)} · ${anime.release_year} · ${anime.total_seasons} Seasons · ${anime.total_episodes} Released Episodes
              ${anime.genres?.length ? ` · ${escapeHtml(anime.genres.join(', '))}` : ''}
            </p>
            <div class="hero-cta-row">
              ${firstReleased
                ? `<a href="/watch/${escapeHtml(firstReleased.id)}" class="btn btn-primary" data-nav="/watch/${escapeHtml(firstReleased.id)}">▶ Watch S1·E${firstReleased.episode_number}</a>`
                : '<span class="badge badge-upcoming">PREMIERING SOON</span>'}
            </div>
          </div>
        </div>
      </section>

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">Seasons &amp; Episodes</h2>
          ${anime.rights_owner ? `<span class="muted-xs">Rights: ${escapeHtml(anime.rights_owner)}</span>` : ''}
        </div>
        ${seasons.length ? `
          <div class="season-tabs" id="season-tabs">
            ${seasons.map((s, idx) => `
              <button type="button" class="tab-pill ${idx === 0 ? 'active' : ''}" data-sidx="${idx}">
                S${s.season_number}: ${escapeHtml(s.title)} (${s.total_episodes} Eps)
              </button>
            `).join('')}
          </div>
          <div id="season-episodes-mount" class="episode-list"></div>
        ` : '<div class="empty-state">No seasons added for this anime yet.</div>'}
      </section>
    `;

    if (seasons.length) {
      const mount = root.querySelector('#season-episodes-mount');
      const renderSeasonEps = (idx) => {
        activeSeasonIdx = idx;
        root.querySelectorAll('#season-tabs .tab-pill').forEach((btn, i) => {
          btn.classList.toggle('active', i === idx);
        });
        const eps = seasons[idx]?.episodes || [];
        if (!eps.length) {
          mount.innerHTML = '<div class="empty-state">No episodes in this season yet.</div>';
          return;
        }
        mount.innerHTML = eps.map((ep) => {
          const isUpcoming = ep.release_status === 'upcoming';
          return `
            <div class="episode-row">
              <div class="episode-row-thumb">
                <img src="${escapeHtml(ep.thumbnail_url || anime.banner_url || anime.poster_url)}" alt="${escapeHtml(ep.title)}" />
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                  <strong>EP ${ep.episode_number}: ${escapeHtml(ep.title)}</strong>
                  ${isUpcoming
                    ? `<span class="badge badge-upcoming">Airs ${formatRelativeOrSchedule(ep.scheduled_at)}</span>`
                    : (ep.is_hindi_dubbed ? '<span class="badge badge-hindi">HINDI</span>' : '')}
                  ${ep.rights_verified && ep.download_enabled ? '<span class="badge badge-dl">DOWNLOADABLE</span>' : ''}
                </div>
                <p class="muted-xs">${escapeHtml(ep.description || '')} · ${formatDuration(ep.duration_seconds)}</p>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  ${isUpcoming
                    ? '<span class="muted-xs">Scheduled — Check back at air time</span>'
                    : `<a href="/watch/${escapeHtml(ep.id)}" class="btn btn-primary btn-xs" data-nav="/watch/${escapeHtml(ep.id)}">▶ Stream Episode</a>`}
                </div>
              </div>
            </div>
          `;
        }).join('');
      };
      renderSeasonEps(0);
      root.querySelector('#season-tabs').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sidx]');
        if (btn) renderSeasonEps(Number(btn.dataset.sidx));
      });
    }
  } catch (err) {
    root.innerHTML = `<div class="empty-state"><h3>Anime Not Found</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

export async function renderWatchPage(root, episodeId, openAuthModal) {
  root.innerHTML = renderSkeletonPage();
  let cleanupPlayer = null;
  try {
    const { episode } = await apiFetch(`/api/episodes/${encodeURIComponent(episodeId)}`);
    const siblings = episode.all_episodes || [];
    const curIdx = siblings.findIndex((e) => e.id === episode.id);
    const nextEp = curIdx >= 0 ? siblings.slice(curIdx + 1).find((e) => e.release_status === 'released') : null;
    const canDownload = episode.rights_verified && episode.download_enabled;

    root.innerHTML = `
      <div style="margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <a href="/anime/${escapeHtml(episode.anime_slug)}" class="btn btn-secondary btn-xs" data-nav="/anime/${escapeHtml(episode.anime_slug)}">← ${escapeHtml(episode.anime_title)}</a>
        <div style="display:flex; gap:8px; align-items:center;">
          ${nextEp ? `<a href="/watch/${escapeHtml(nextEp.id)}" class="btn btn-accent btn-xs" data-nav="/watch/${escapeHtml(nextEp.id)}">Next: S${nextEp.season_number}·E${nextEp.episode_number} →</a>` : ''}
        </div>
      </div>

      <div class="watch-layout">
        <div>
          <div id="watch-player-mount"></div>
          <div class="panel-card" style="margin-top:14px;">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:12px;">
              <div>
                <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
                  <span class="badge badge-hindi">S${episode.season_number} · EP ${episode.episode_number}</span>
                  ${episode.is_hindi_dubbed ? '<span class="badge badge-multi">HINDI · EN · JA</span>' : ''}
                  ${canDownload ? '<span class="badge badge-dl">AUTHORIZED DOWNLOAD</span>' : '<span class="badge badge-offline">STREAM ONLY</span>'}
                </div>
                <h1 style="margin:0 0 6px; font-size:1.25rem;">${escapeHtml(episode.title)}</h1>
                <p class="muted-xs" style="font-size:0.88rem; line-height:1.5;">${escapeHtml(episode.description || '')}</p>
              </div>
              <div>
                <button type="button" id="ep-download-btn" class="btn ${canDownload ? 'btn-success' : 'btn-outline'} btn-sm" ${canDownload ? '' : 'disabled'}>
                  ${canDownload ? '⬇ Download Authorized Media' : '🔒 Download Locked'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <aside class="panel-card">
          <h3>Episodes (${siblings.length})</h3>
          <div class="episode-list">
            ${siblings.map((s) => `
              <a href="${s.release_status === 'released' ? `/watch/${escapeHtml(s.id)}` : `/anime/${escapeHtml(episode.anime_slug)}`}"
                 class="episode-row ${s.id === episode.id ? 'active' : ''}"
                 style="grid-template-columns: 1fr;"
                 data-nav="${s.release_status === 'released' ? `/watch/${escapeHtml(s.id)}` : `/anime/${escapeHtml(episode.anime_slug)}`}">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <div>
                    <strong>S${s.season_number}·E${s.episode_number}</strong> · ${escapeHtml(s.title)}
                  </div>
                  ${s.release_status === 'upcoming'
                    ? '<span class="badge badge-upcoming">UPCOMING</span>'
                    : (s.id === episode.id ? '<span class="badge badge-live">PLAYING</span>' : '<span class="muted-xs">▶</span>')}
                </div>
              </a>
            `).join('')}
          </div>
        </aside>
      </div>
    `;

    const playerMount = root.querySelector('#watch-player-mount');
    cleanupPlayer = mountEpisodePlayer(playerMount, episode);

    const dlBtn = root.querySelector('#ep-download-btn');
    dlBtn?.addEventListener('click', () => {
      if (!canDownload) return;
      if (!state.user) {
        showToast('Please sign in to access authorized downloads.', 'error');
        openAuthModal?.();
        return;
      }
      window.location.href = `/api/download/${encodeURIComponent(episode.id)}`;
      showToast('Starting authorized download...', 'success');
    });
  } catch (err) {
    root.innerHTML = `<div class="empty-state"><h3>Could not load episode</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
  return () => cleanupPlayer?.();
}
