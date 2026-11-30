import { apiFetch, escapeHtml, formatRelativeOrSchedule, renderSkeletonPage, showToast, state } from './api.js';

export async function renderAdminPage(root, openAuthModal, onDataChanged) {
  if (!state.user || state.user.role !== 'admin') {
    root.innerHTML = `
      <div class="empty-state" style="max-width:520px; margin:32px auto;">
        <h2>🔐 Admin Dashboard Protected</h2>
        <p>${state.user ? 'Your account has Viewer permissions. Sign in with an Admin account to manage anime, episodes, uploads, banners, and live streams.' : 'Sign in with an Admin account to open the KuroStream Admin Console.'}</p>
        <button type="button" class="btn btn-primary" id="admin-signin-btn">Sign In as Admin</button>
      </div>
    `;
    root.querySelector('#admin-signin-btn')?.addEventListener('click', () => openAuthModal?.());
    return;
  }

  root.innerHTML = renderSkeletonPage();
  let activeTab = 'analytics';

  async function refresh() {
    try {
      const data = await apiFetch('/api/admin/overview');
      renderDashboard(data);
    } catch (err) {
      root.innerHTML = `<div class="empty-state"><h3>Admin Load Error</h3><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function renderDashboard(data) {
    const t = data.analytics?.totals || {};
    const animeList = data.anime || [];
    const banners = data.banners || [];
    const liveList = data.live_streams || [];
    const settings = data.settings || {};

    root.innerHTML = `
      <div class="section-head">
        <h1 class="section-title">⚙️ KuroStream Admin Console</h1>
        <span class="badge badge-multi">Mode: ${escapeHtml(data.storage_mode)}</span>
      </div>

      <div class="season-tabs" id="admin-tabs">
        ${[
          ['analytics', '📊 Analytics & Settings'],
          ['live', '📡 Live Streams'],
          ['anime', '🎬 Anime & Trending'],
          ['episodes', '📺 Seasons & Episodes'],
          ['upload', '⬆️ Media Upload'],
          ['banners', '🖼️ Hero Banners'],
        ].map(([id, label]) => `
          <button type="button" class="tab-pill ${activeTab === id ? 'active' : ''}" data-atab="${id}">${label}</button>
        `).join('')}
      </div>

      <div id="admin-tab-body"></div>
    `;

    root.querySelector('#admin-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-atab]');
      if (!btn) return;
      activeTab = btn.dataset.atab;
      renderDashboard(data);
    });

    const body = root.querySelector('#admin-tab-body');

    if (activeTab === 'analytics') {
      body.innerHTML = `
        <div class="stats-grid">
          <div class="stat-card"><div class="stat-label">Total Anime</div><div class="stat-value">${t.anime || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Seasons</div><div class="stat-value">${t.seasons || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Episodes</div><div class="stat-value">${t.episodes || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Hindi Dubs</div><div class="stat-value">${t.hindi_episodes || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Users</div><div class="stat-value">${t.users || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Video Views</div><div class="stat-value">${t.video_views || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Downloads</div><div class="stat-value">${t.downloads || 0}</div></div>
          <div class="stat-card"><div class="stat-label">Live Viewers</div><div class="stat-value">${t.live_viewers || 0}</div></div>
        </div>

        <div class="panel-card">
          <h3>Platform Settings</h3>
          <form id="settings-form" class="form-grid two-col">
            <div class="field">
              <label>Platform Name</label>
              <input type="text" id="set-site-name" value="${escapeHtml(settings.site_name || 'KuroStream')}" required />
            </div>
            <div class="field">
              <label>Primary Audio Language</label>
              <select id="set-lang">
                <option value="hi" ${settings.primary_language === 'hi' ? 'selected' : ''}>Hindi (hi)</option>
                <option value="en" ${settings.primary_language === 'en' ? 'selected' : ''}>English (en)</option>
                <option value="ja" ${settings.primary_language === 'ja' ? 'selected' : ''}>Japanese (ja)</option>
              </select>
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Homepage Tagline</label>
              <input type="text" id="set-tagline" value="${escapeHtml(settings.tagline || '')}" />
            </div>
            <div><button type="submit" class="btn btn-primary btn-sm">Save Settings</button></div>
          </form>
        </div>

        <div class="panel-card">
          <h3>Top Performing Series</h3>
          <div class="admin-list">
            ${(data.analytics?.top_anime || []).map((a) => `
              <div class="admin-item">
                <div><strong>${escapeHtml(a.title)}</strong> ${a.has_hindi_dub ? '<span class="badge badge-hindi">HINDI</span>' : ''}</div>
                <div class="muted-xs">${a.views} views · ${a.downloads} downloads</div>
              </div>
            `).join('') || '<div class="muted-xs">No analytics recorded yet.</div>'}
          </div>
        </div>
      `;
      body.querySelector('#settings-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/api/admin/settings', {
            method: 'PATCH',
            body: {
              site_name: body.querySelector('#set-site-name').value.trim(),
              primary_language: body.querySelector('#set-lang').value,
              tagline: body.querySelector('#set-tagline').value.trim(),
            },
          });
          showToast('Platform settings saved!', 'success');
          onDataChanged?.();
          await refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    if (activeTab === 'live') {
      body.innerHTML = `
        <div class="panel-card">
          <h3>Create / Schedule Live Stream</h3>
          <form id="create-live-form" class="form-grid two-col">
            <div class="field">
              <label>Stream Title</label>
              <input type="text" id="live-title" required placeholder="Episode Premiere Live Watch Party" />
            </div>
            <div class="field">
              <label>Source Type</label>
              <select id="live-source">
                <option value="hls">HLS (.m3u8)</option>
                <option value="mp4">MP4 Stream</option>
                <option value="youtube_live">YouTube Live (Authorized Embed)</option>
              </select>
            </div>
            <div class="field">
              <label>Stream URL or YouTube Live URL / Video ID</label>
              <input type="text" id="live-url" placeholder="https://... or YouTube Live ID" />
            </div>
            <div class="field">
              <label>Scheduled Start (ISO or Local)</label>
              <input type="datetime-local" id="live-sched" />
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Description</label>
              <textarea id="live-desc" placeholder="Describe the live premiere or broadcast..."></textarea>
            </div>
            <div class="check-row" style="grid-column: 1 / -1;">
              <label class="check-label"><input type="checkbox" id="live-auth" /> Authorized for embed / broadcast</label>
              <label class="check-label"><input type="checkbox" id="live-go-now" /> Start LIVE immediately</label>
            </div>
            <div><button type="submit" class="btn btn-primary">Save Live Event</button></div>
          </form>
        </div>

        <div class="panel-card">
          <h3>Manage Live Events (${liveList.length})</h3>
          <div class="admin-list">
            ${liveList.map((lv) => `
              <div class="admin-item">
                <div>
                  <div style="display:flex; gap:6px; align-items:center; margin-bottom:4px;">
                    ${lv.status === 'live' ? '<span class="badge badge-live">LIVE</span>' : `<span class="badge badge-offline">${escapeHtml(lv.status.toUpperCase())}</span>`}
                    <span class="badge badge-multi">${escapeHtml(lv.source_type)}</span>
                    ${lv.scheduled_start ? `<span class="muted-xs">${formatRelativeOrSchedule(lv.scheduled_start)}</span>` : ''}
                  </div>
                  <strong>${escapeHtml(lv.title)}</strong>
                  <div class="muted-xs">${escapeHtml(lv.description)}</div>
                </div>
                <div class="admin-item-actions">
                  ${lv.status !== 'live'
                    ? `<button type="button" class="btn btn-success btn-xs" data-live-status="live" data-id="${escapeHtml(lv.id)}">Go Live</button>`
                    : `<button type="button" class="btn btn-danger btn-xs" data-live-status="ended" data-id="${escapeHtml(lv.id)}">End Live</button>`}
                  <button type="button" class="btn btn-secondary btn-xs" data-live-status="scheduled" data-id="${escapeHtml(lv.id)}">Schedule</button>
                  <button type="button" class="btn btn-danger btn-xs" data-del-live="${escapeHtml(lv.id)}">Delete</button>
                </div>
              </div>
            `).join('') || '<div class="empty-state">No live streams configured.</div>'}
          </div>
        </div>
      `;

      body.querySelector('#create-live-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const schedVal = body.querySelector('#live-sched').value;
        try {
          await apiFetch('/api/admin/live', {
            method: 'POST',
            body: {
              title: body.querySelector('#live-title').value.trim(),
              source_type: body.querySelector('#live-source').value,
              stream_url: body.querySelector('#live-url').value.trim(),
              youtube_video_id: body.querySelector('#live-url').value.trim(),
              description: body.querySelector('#live-desc').value.trim(),
              scheduled_start: schedVal ? new Date(schedVal).toISOString() : null,
              embed_authorized: body.querySelector('#live-auth').checked,
              status: body.querySelector('#live-go-now').checked ? 'live' : 'scheduled',
            },
          });
          showToast('Live event saved!', 'success');
          onDataChanged?.();
          await refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      body.addEventListener('click', async (e) => {
        const statusBtn = e.target.closest('[data-live-status]');
        if (statusBtn) {
          try {
            await apiFetch(`/api/admin/live/${encodeURIComponent(statusBtn.dataset.id)}/status`, {
              method: 'POST',
              body: { status: statusBtn.dataset.liveStatus },
            });
            showToast(`Stream updated to ${statusBtn.dataset.liveStatus.toUpperCase()}`, 'success');
            onDataChanged?.();
            await refresh();
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
        const delBtn = e.target.closest('[data-del-live]');
        if (delBtn) {
          try {
            await apiFetch(`/api/admin/live/${encodeURIComponent(delBtn.dataset.delLive)}`, { method: 'DELETE' });
            showToast('Live event deleted.', 'success');
            onDataChanged?.();
            await refresh();
          } catch (err) {
            showToast(err.message, 'error');
          }
        }
      });
    }

    if (activeTab === 'anime') {
      body.innerHTML = `
        <div class="panel-card">
          <h3>Add New Anime Series</h3>
          <form id="create-anime-form" class="form-grid two-col">
            <div class="field"><label>Title</label><input type="text" id="an-title" required placeholder="Blade of Dawn" /></div>
            <div class="field"><label>Genres (comma-separated)</label><input type="text" id="an-genres" value="Action, Fantasy" /></div>
            <div class="field"><label>Studio</label><input type="text" id="an-studio" value="KuroStream Originals" /></div>
            <div class="field"><label>Status</label>
              <select id="an-status"><option value="airing">Airing</option><option value="completed">Completed</option><option value="upcoming">Upcoming</option></select>
            </div>
            <div class="field"><label>Poster URL</label><input type="text" id="an-poster" value="/media/posters/crimson-blade.svg" /></div>
            <div class="field"><label>Banner URL</label><input type="text" id="an-banner" value="/media/banners/crimson-blade-banner.svg" /></div>
            <div class="field" style="grid-column: 1 / -1;"><label>Synopsis</label><textarea id="an-synopsis" required placeholder="Original anime synopsis..."></textarea></div>
            <div class="check-row" style="grid-column: 1 / -1;">
              <label class="check-label"><input type="checkbox" id="an-hindi" checked /> Hindi Dubbed</label>
              <label class="check-label"><input type="checkbox" id="an-trending" checked /> Trending</label>
              <label class="check-label"><input type="checkbox" id="an-popular" checked /> Popular</label>
              <label class="check-label"><input type="checkbox" id="an-pub" checked /> Published</label>
            </div>
            <div><button type="submit" class="btn btn-primary">Create Anime</button></div>
          </form>
        </div>

        <div class="panel-card">
          <h3>Catalog &amp; Trending Management (${animeList.length})</h3>
          <div class="admin-list">
            ${animeList.map((a) => `
              <div class="admin-item">
                <div>
                  <strong>${escapeHtml(a.title)}</strong>
                  <div class="muted-xs">${a.total_seasons} seasons · ${a.total_episodes} episodes · ${a.has_hindi_dub ? 'Hindi Dub' : 'Sub'}</div>
                </div>
                <div class="admin-item-actions">
                  <button type="button" class="btn ${a.is_trending ? 'btn-accent' : 'btn-secondary'} btn-xs" data-toggle-trend="${escapeHtml(a.id)}" data-cur="${a.is_trending ? '1' : '0'}">${a.is_trending ? '★ Trending' : 'Set Trending'}</button>
                  <button type="button" class="btn ${a.has_hindi_dub ? 'btn-success' : 'btn-secondary'} btn-xs" data-toggle-hindi="${escapeHtml(a.id)}" data-cur="${a.has_hindi_dub ? '1' : '0'}">${a.has_hindi_dub ? 'Hindi ON' : 'Hindi OFF'}</button>
                  <button type="button" class="btn btn-danger btn-xs" data-del-anime="${escapeHtml(a.id)}">Delete</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      body.querySelector('#create-anime-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/api/admin/anime', {
            method: 'POST',
            body: {
              title: body.querySelector('#an-title').value.trim(),
              genres: body.querySelector('#an-genres').value,
              studio: body.querySelector('#an-studio').value.trim(),
              status: body.querySelector('#an-status').value,
              poster_url: body.querySelector('#an-poster').value.trim(),
              banner_url: body.querySelector('#an-banner').value.trim(),
              synopsis: body.querySelector('#an-synopsis').value.trim(),
              has_hindi_dub: body.querySelector('#an-hindi').checked,
              is_trending: body.querySelector('#an-trending').checked,
              is_popular: body.querySelector('#an-popular').checked,
              is_published: body.querySelector('#an-pub').checked,
            },
          });
          showToast('Anime created!', 'success');
          await refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      body.addEventListener('click', async (e) => {
        const trendBtn = e.target.closest('[data-toggle-trend]');
        if (trendBtn) {
          await apiFetch(`/api/admin/anime/${encodeURIComponent(trendBtn.dataset.toggleTrend)}`, {
            method: 'PATCH',
            body: { is_trending: trendBtn.dataset.cur !== '1' },
          });
          showToast('Trending updated.', 'success');
          await refresh();
        }
        const hiBtn = e.target.closest('[data-toggle-hindi]');
        if (hiBtn) {
          await apiFetch(`/api/admin/anime/${encodeURIComponent(hiBtn.dataset.toggleHindi)}`, {
            method: 'PATCH',
            body: { has_hindi_dub: hiBtn.dataset.cur !== '1' },
          });
          showToast('Hindi Dub flag updated.', 'success');
          await refresh();
        }
        const delBtn = e.target.closest('[data-del-anime]');
        if (delBtn) {
          await apiFetch(`/api/admin/anime/${encodeURIComponent(delBtn.dataset.delAnime)}`, { method: 'DELETE' });
          showToast('Anime deleted.', 'success');
          await refresh();
        }
      });
    }

    if (activeTab === 'episodes') {
      const selectedAnimeId = animeList[0]?.id || '';
      body.innerHTML = `
        <div class="panel-card">
          <h3>Select Anime Series</h3>
          <div class="field">
            <select id="ep-anime-pick">
              ${animeList.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.title)} (${a.total_seasons} seasons, ${a.total_episodes} eps)</option>`).join('')}
            </select>
          </div>
          <div id="ep-manager-detail" style="margin-top:16px;"></div>
        </div>
      `;

      async function loadAnimeDetailForAdmin(animeId) {
        const mount = body.querySelector('#ep-manager-detail');
        if (!animeId) {
          mount.innerHTML = '<div class="empty-state">Create an anime first.</div>';
          return;
        }
        const { anime } = await apiFetch(`/api/admin/anime/${encodeURIComponent(animeId)}`);
        const seasons = anime.seasons || [];
        mount.innerHTML = `
          <form id="add-season-form" class="form-grid two-col" style="padding-bottom:16px; border-bottom:1px solid var(--border); margin-bottom:16px;">
            <div class="field"><label>New Season Number</label><input type="number" id="sn-num" min="1" value="${seasons.length + 1}" required /></div>
            <div class="field"><label>Season Title</label><input type="text" id="sn-title" value="Season ${seasons.length + 1}" required /></div>
            <div><button type="submit" class="btn btn-secondary btn-sm">+ Add Season</button></div>
          </form>

          ${seasons.length ? `
            <form id="add-episode-form" class="form-grid two-col" style="padding-bottom:16px; border-bottom:1px solid var(--border); margin-bottom:16px;">
              <div class="field">
                <label>Season</label>
                <select id="ep-season-id">${seasons.map((s) => `<option value="${escapeHtml(s.id)}">S${s.season_number}: ${escapeHtml(s.title)}</option>`).join('')}</select>
              </div>
              <div class="field"><label>Episode Number</label><input type="number" id="ep-num" min="1" value="1" required /></div>
              <div class="field"><label>Episode Title</label><input type="text" id="ep-title" required placeholder="Episode Title" /></div>
              <div class="field"><label>Release Status</label>
                <select id="ep-rel"><option value="released">Released Now</option><option value="upcoming">Upcoming Schedule</option></select>
              </div>
              <div class="field"><label>Stream Type</label>
                <select id="ep-stype"><option value="mp4">MP4</option><option value="hls">HLS (.m3u8)</option><option value="demo">Demo Signal</option></select>
              </div>
              <div class="field"><label>Main Stream / MP4 / HLS URL</label><input type="text" id="ep-stream-url" placeholder="/api/uploads/... or https://..." /></div>
              <div class="field"><label>Hindi Audio Stream URL (Optional)</label><input type="text" id="ep-hi-url" placeholder="/api/uploads/..." /></div>
              <div class="field"><label>English / Japanese URL (Optional)</label><input type="text" id="ep-en-url" placeholder="/api/uploads/..." /></div>
              <div class="field"><label>Scheduled Air Time (for Upcoming)</label><input type="datetime-local" id="ep-sched" /></div>
              <div class="check-row" style="grid-column: 1 / -1;">
                <label class="check-label"><input type="checkbox" id="ep-hindi" checked /> Hindi Dubbed</label>
                <label class="check-label"><input type="checkbox" id="ep-rights" checked /> Rights Verified</label>
                <label class="check-label"><input type="checkbox" id="ep-dl" checked /> Authorized Download Enabled</label>
              </div>
              <div><button type="submit" class="btn btn-primary">+ Upload / Save Episode</button></div>
            </form>
          ` : ''}

          <div class="admin-list">
            ${seasons.map((s) => `
              <div style="margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <strong>Season ${s.season_number}: ${escapeHtml(s.title)} (${s.total_episodes} episodes)</strong>
                  <button type="button" class="btn btn-danger btn-xs" data-del-season="${escapeHtml(s.id)}">Delete Season</button>
                </div>
                ${(s.episodes || []).map((ep) => `
                  <div class="admin-item" style="margin-bottom:6px;">
                    <div>
                      <strong>EP ${ep.episode_number}: ${escapeHtml(ep.title)}</strong>
                      <div class="muted-xs">${ep.release_status} · ${ep.is_hindi_dubbed ? 'Hindi Dub' : 'Sub'} · ${ep.rights_verified && ep.download_enabled ? 'Downloadable' : 'Stream Only'}</div>
                    </div>
                    <div class="admin-item-actions">
                      ${ep.release_status === 'upcoming' ? `<button type="button" class="btn btn-success btn-xs" data-pub-ep="${escapeHtml(ep.id)}">Release Now</button>` : ''}
                      <button type="button" class="btn btn-danger btn-xs" data-del-ep="${escapeHtml(ep.id)}">Delete</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `).join('')}
          </div>
        `;

        mount.querySelector('#add-season-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/admin/seasons', {
              method: 'POST',
              body: {
                anime_id: anime.id,
                season_number: Number(mount.querySelector('#sn-num').value),
                title: mount.querySelector('#sn-title').value.trim(),
              },
            });
            showToast('Season added!', 'success');
            await loadAnimeDetailForAdmin(anime.id);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });

        mount.querySelector('#add-episode-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const sched = mount.querySelector('#ep-sched').value;
          const mainUrl = mount.querySelector('#ep-stream-url').value.trim();
          const stype = mount.querySelector('#ep-stype').value;
          try {
            await apiFetch('/api/admin/episodes', {
              method: 'POST',
              body: {
                anime_id: anime.id,
                season_id: mount.querySelector('#ep-season-id').value,
                episode_number: Number(mount.querySelector('#ep-num').value),
                title: mount.querySelector('#ep-title').value.trim(),
                release_status: mount.querySelector('#ep-rel').value,
                stream_type: stype,
                stream_url: stype === 'mp4' ? mainUrl : '',
                hls_url: stype === 'hls' ? mainUrl : '',
                hindi_audio_url: mount.querySelector('#ep-hi-url').value.trim(),
                english_audio_url: mount.querySelector('#ep-en-url').value.trim(),
                scheduled_at: sched ? new Date(sched).toISOString() : null,
                is_hindi_dubbed: mount.querySelector('#ep-hindi').checked,
                rights_verified: mount.querySelector('#ep-rights').checked,
                download_enabled: mount.querySelector('#ep-dl').checked,
                subtitles_json: {
                  hi: '/media/subtitles/demo-hi.vtt',
                  en: '/media/subtitles/demo-en.vtt',
                  ja: '/media/subtitles/demo-ja.vtt',
                },
              },
            });
            showToast('Episode saved!', 'success');
            await loadAnimeDetailForAdmin(anime.id);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });

        mount.addEventListener('click', async (e) => {
          const pubBtn = e.target.closest('[data-pub-ep]');
          if (pubBtn) {
            await apiFetch(`/api/admin/episodes/${encodeURIComponent(pubBtn.dataset.pubEp)}`, {
              method: 'PATCH',
              body: { release_status: 'released', published_at: new Date().toISOString() },
            });
            showToast('Episode published!', 'success');
            await loadAnimeDetailForAdmin(anime.id);
          }
          const delEp = e.target.closest('[data-del-ep]');
          if (delEp) {
            await apiFetch(`/api/admin/episodes/${encodeURIComponent(delEp.dataset.delEp)}`, { method: 'DELETE' });
            showToast('Episode deleted.', 'success');
            await loadAnimeDetailForAdmin(anime.id);
          }
          const delSn = e.target.closest('[data-del-season]');
          if (delSn) {
            await apiFetch(`/api/admin/seasons/${encodeURIComponent(delSn.dataset.delSeason)}`, { method: 'DELETE' });
            showToast('Season deleted.', 'success');
            await loadAnimeDetailForAdmin(anime.id);
          }
        });
      }

      const pick = body.querySelector('#ep-anime-pick');
      pick.addEventListener('change', () => loadAnimeDetailForAdmin(pick.value));
      await loadAnimeDetailForAdmin(selectedAnimeId);
    }

    if (activeTab === 'upload') {
      body.innerHTML = `
        <div class="panel-card">
          <h3>Upload Video, Subtitles (.vtt), HLS (.m3u8) or Artwork</h3>
          <form id="media-upload-form" class="stack-form">
            <div class="field">
              <label>Media Category</label>
              <select id="up-cat">
                <option value="episodes">Episode Video (.mp4 / .webm / .m3u8)</option>
                <option value="subtitles">Subtitles (.vtt)</option>
                <option value="posters">Posters &amp; Banners (.jpg / .png / .webp / .svg)</option>
              </select>
            </div>
            <div class="field">
              <label>Choose File</label>
              <input type="file" id="up-file" required />
            </div>
            <button type="submit" class="btn btn-primary">Upload Media</button>
          </form>
          <div id="upload-result" style="margin-top:14px;"></div>
        </div>
      `;
      body.querySelector('#media-upload-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fileInput = body.querySelector('#up-file');
        const file = fileInput.files?.[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('category', body.querySelector('#up-cat').value);
        fd.append('file', file);
        const out = body.querySelector('#upload-result');
        out.innerHTML = '<div class="muted-xs">Uploading...</div>';
        try {
          const res = await apiFetch('/api/admin/upload', { method: 'POST', body: fd });
          out.innerHTML = `
            <div class="panel-card" style="background:var(--bg-card);">
              <strong style="color:#6ee7b7;">Uploaded Successfully (${res.storage})</strong>
              <div class="muted-xs" style="margin-top:6px;">URL: <code>${escapeHtml(res.url)}</code></div>
            </div>
          `;
          showToast('Media uploaded!', 'success');
        } catch (err) {
          out.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
        }
      });
    }

    if (activeTab === 'banners') {
      body.innerHTML = `
        <div class="panel-card">
          <h3>Add Homepage Hero Banner</h3>
          <form id="create-banner-form" class="form-grid two-col">
            <div class="field"><label>Title</label><input type="text" id="bn-title" required placeholder="Featured Anime Premiere" /></div>
            <div class="field"><label>Badge Text</label><input type="text" id="bn-badge" value="NEW HINDI DUB" /></div>
            <div class="field"><label>Banner Image URL</label><input type="text" id="bn-img" value="/media/banners/neon-ronin-banner.svg" required /></div>
            <div class="field"><label>CTA Link</label><input type="text" id="bn-link" value="/anime/crimson-blade-eclipse" required /></div>
            <div class="field" style="grid-column: 1 / -1;"><label>Subtitle</label><input type="text" id="bn-sub" placeholder="Stream the newest episode now..." /></div>
            <div><button type="submit" class="btn btn-primary">Add Banner</button></div>
          </form>
        </div>

        <div class="panel-card">
          <h3>Homepage Banners (${banners.length})</h3>
          <div class="admin-list">
            ${banners.map((b) => `
              <div class="admin-item">
                <div>
                  <span class="badge ${b.is_active ? 'badge-hindi' : 'badge-offline'}">${b.is_active ? 'ACTIVE' : 'HIDDEN'}</span>
                  <strong style="margin-left:8px;">${escapeHtml(b.title)}</strong>
                  <div class="muted-xs">${escapeHtml(b.subtitle)}</div>
                </div>
                <div class="admin-item-actions">
                  <button type="button" class="btn btn-secondary btn-xs" data-toggle-ban="${escapeHtml(b.id)}" data-cur="${b.is_active ? '1' : '0'}">${b.is_active ? 'Hide' : 'Show'}</button>
                  <button type="button" class="btn btn-danger btn-xs" data-del-ban="${escapeHtml(b.id)}">Delete</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      body.querySelector('#create-banner-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiFetch('/api/admin/banners', {
            method: 'POST',
            body: {
              title: body.querySelector('#bn-title').value.trim(),
              badge_text: body.querySelector('#bn-badge').value.trim(),
              image_url: body.querySelector('#bn-img').value.trim(),
              cta_link: body.querySelector('#bn-link').value.trim(),
              subtitle: body.querySelector('#bn-sub').value.trim(),
              is_active: true,
            },
          });
          showToast('Banner added!', 'success');
          await refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      body.addEventListener('click', async (e) => {
        const tog = e.target.closest('[data-toggle-ban]');
        if (tog) {
          await apiFetch(`/api/admin/banners/${encodeURIComponent(tog.dataset.toggleBan)}`, {
            method: 'PATCH',
            body: { is_active: tog.dataset.cur !== '1' },
          });
          await refresh();
        }
        const del = e.target.closest('[data-del-ban]');
        if (del) {
          await apiFetch(`/api/admin/banners/${encodeURIComponent(del.dataset.delBan)}`, { method: 'DELETE' });
          await refresh();
        }
      });
    }
  }

  await refresh();
}
