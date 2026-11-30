import { apiFetch, escapeHtml, formatRelativeOrSchedule, renderSkeletonPage, state } from './api.js';
import { renderLiveStreamPlayerHtml } from './player.js';

export async function renderLivePage(root) {
  root.innerHTML = renderSkeletonPage();
  let heartbeatTimer = null;

  try {
    const data = await apiFetch('/api/live');
    const active = data.active;
    const scheduled = data.scheduled || [];
    const ended = data.ended || [];
    state.activeLive = active || null;

    const sessionKey = localStorage.getItem('ks_live_session') || (() => {
      const k = `ks_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      localStorage.setItem('ks_live_session', k);
      return k;
    })();

    root.innerHTML = `
      <div class="section-head">
        <h1 class="section-title">
          ${active ? '<span class="badge badge-live">LIVE NOW</span>' : '<span class="badge badge-offline">OFFLINE</span>'}
          <span>Live Anime Broadcast Center</span>
        </h1>
        ${state.user?.role === 'admin' ? '<a href="/admin" class="btn btn-secondary btn-xs" data-nav="/admin">Manage Live in Admin</a>' : ''}
      </div>

      ${active ? `
        <div class="panel-card" style="border-color: rgba(225, 29, 72, 0.4);">
          ${renderLiveStreamPlayerHtml(active)}
          <div style="margin-top:14px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px;">
            <div>
              <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:8px;">
                <span class="badge badge-live">LIVE</span>
                <span class="badge badge-multi" id="live-viewer-pill">${Number(active.viewer_count || 1)} Live Viewers</span>
                <span class="badge badge-offline">${escapeHtml(active.source_type.toUpperCase())}</span>
              </div>
              <h2 style="margin:0 0 6px; font-size:1.3rem;">${escapeHtml(active.title)}</h2>
              <p class="muted-xs" style="font-size:0.92rem; line-height:1.5;">${escapeHtml(active.description)}</p>
            </div>
          </div>
        </div>
      ` : `
        <div class="empty-state" style="margin-bottom:22px;">
          <span class="badge badge-offline" style="margin-bottom:10px;">OFFLINE</span>
          <h2 style="margin:8px 0;">No Stream Is Live Right Now</h2>
          <p>The LIVE badge only appears when an Admin confirms and starts an active broadcast. Check scheduled live events below.</p>
        </div>
      `}

      <section class="section-block">
        <div class="section-head">
          <h2 class="section-title">🗓️ Scheduled Live Events</h2>
        </div>
        ${scheduled.length ? `
          <div class="admin-list">
            ${scheduled.map((ev) => `
              <div class="admin-item">
                <div>
                  <div style="display:flex; gap:8px; align-items:center; margin-bottom:4px;">
                    <span class="badge badge-upcoming">SCHEDULED · ${formatRelativeOrSchedule(ev.scheduled_start)}</span>
                    <span class="badge badge-offline">${escapeHtml(ev.source_type.toUpperCase())}</span>
                  </div>
                  <strong>${escapeHtml(ev.title)}</strong>
                  <div class="muted-xs">${escapeHtml(ev.description)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<div class="empty-state">No upcoming live events scheduled.</div>'}
      </section>

      ${ended.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2 class="section-title">📼 Recent Past Broadcasts</h2>
          </div>
          <div class="admin-list">
            ${ended.map((ev) => `
              <div class="admin-item">
                <div>
                  <span class="badge badge-offline">ENDED</span>
                  <strong style="margin-left:8px;">${escapeHtml(ev.title)}</strong>
                  <div class="muted-xs">${escapeHtml(ev.description)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}
    `;

    if (active) {
      const sendBeat = async () => {
        try {
          const hb = await apiFetch(`/api/live/${encodeURIComponent(active.id)}/heartbeat`, {
            method: 'POST',
            body: { session_key: sessionKey },
          });
          const pill = root.querySelector('#live-viewer-pill');
          if (pill && hb.is_live) pill.textContent = `${hb.viewer_count} Live Viewers`;
        } catch {
          // ignore
        }
      };
      sendBeat();
      heartbeatTimer = setInterval(sendBeat, 15000);
    }
  } catch (err) {
    root.innerHTML = `<div class="empty-state"><h3>Live hub unavailable</h3><p>${escapeHtml(err.message)}</p></div>`;
  }

  return () => clearInterval(heartbeatTimer);
}
