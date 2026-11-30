import { apiFetch, showToast, state } from './api.js';
import { renderHomePage, renderBrowsePage } from './home.js';
import { renderAnimeDetailPage, renderWatchPage } from './anime-detail.js';
import { renderLivePage } from './live.js';
import { renderAdminPage } from './admin.js';

const mainEl = document.getElementById('app-main');
const authBtn = document.getElementById('auth-btn');
const authModal = document.getElementById('auth-modal');
const authForm = document.getElementById('auth-form');
const authErr = document.getElementById('auth-error');
const demoQuickBox = document.getElementById('demo-quick-login');
let authMode = 'login';
let cleanupRoute = null;

function dismissSplash() {
  const splash = document.getElementById('intro-splash');
  if (splash && !splash.classList.contains('hidden')) {
    splash.classList.add('hidden');
  }
}

document.getElementById('skip-intro-btn')?.addEventListener('click', dismissSplash);
setTimeout(dismissSplash, 1150);

function updateAuthAndLiveUi() {
  if (state.user) {
    authBtn.textContent = state.user.role === 'admin'
      ? `Admin: ${state.user.display_name.split(' ')[0]}`
      : state.user.display_name.split(' ')[0];
  } else {
    authBtn.textContent = 'Sign In';
  }
  const hasLive = Boolean(state.activeLive && state.activeLive.status === 'live');
  const dot = document.getElementById('nav-live-dot');
  const mobPill = document.getElementById('mob-live-pill');
  if (dot) dot.hidden = !hasLive;
  if (mobPill) mobPill.hidden = !hasLive;

  const brand = state.settings?.site_name || 'KuroStream';
  const hdr = document.getElementById('header-brand-name');
  const intro = document.getElementById('intro-brand-name');
  if (hdr) hdr.textContent = brand;
  if (intro) intro.textContent = brand.toUpperCase();
}

function openAuthModal() {
  if (state.user) {
    // Offer quick sign-out when already logged in
    if (authBtn.dataset.confirmLogout === '1') {
      apiFetch('/api/auth/logout', { method: 'POST' }).then(() => {
        state.user = null;
        authBtn.dataset.confirmLogout = '';
        updateAuthAndLiveUi();
        showToast('Signed out.', 'info');
        navigate(window.location.pathname + window.location.search, false);
      });
      return;
    }
    authBtn.dataset.confirmLogout = '1';
    authBtn.textContent = 'Tap again to Sign Out';
    setTimeout(() => {
      authBtn.dataset.confirmLogout = '';
      updateAuthAndLiveUi();
    }, 3000);
    return;
  }
  authErr.hidden = true;
  authModal.hidden = false;
  if (state.demoMode && state.demoHint) {
    demoQuickBox.hidden = false;
  }
}

function closeAuthModal() {
  authModal.hidden = true;
}

authBtn.addEventListener('click', openAuthModal);
document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
authModal.addEventListener('click', (e) => {
  if (e.target === authModal) closeAuthModal();
});

document.querySelectorAll('.auth-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.authTab;
    document.querySelectorAll('.auth-tab').forEach((t) => t.classList.toggle('active', t === tab));
    document.getElementById('auth-name-group').hidden = authMode !== 'register';
    document.getElementById('auth-modal-title').textContent = authMode === 'register' ? 'Create KuroStream Account' : 'Sign In to KuroStream';
    document.getElementById('auth-submit-btn').textContent = authMode === 'register' ? 'Create Account' : 'Sign In';
    authErr.hidden = true;
  });
});

document.getElementById('fill-demo-viewer')?.addEventListener('click', () => {
  document.getElementById('auth-email').value = state.demoHint?.user_email || 'viewer@kurostream.local';
  document.getElementById('auth-password').value = 'ViewerPass!2026';
});

document.getElementById('fill-demo-admin')?.addEventListener('click', () => {
  document.getElementById('auth-email').value = state.demoHint?.admin_email || 'admin@kurostream.local';
  document.getElementById('auth-password').value = 'KuroAdmin!2026';
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authErr.hidden = true;
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const displayName = document.getElementById('auth-name').value.trim();

  try {
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const data = await apiFetch(endpoint, {
      method: 'POST',
      body: authMode === 'register' ? { email, password, display_name: displayName } : { email, password },
    });
    state.user = data.user;
    closeAuthModal();
    updateAuthAndLiveUi();
    showToast(`Welcome, ${data.user.display_name}!`, 'success');
    navigate(window.location.pathname + window.location.search, false);
  } catch (err) {
    authErr.textContent = err.message;
    authErr.hidden = false;
  }
});

document.getElementById('header-search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('header-search-input').value.trim();
  navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
});

function markActiveNav(pathname) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const target = el.getAttribute('data-nav');
    if (target === '/' && pathname === '/') el.classList.add('active');
    else if (target !== '/' && pathname.startsWith(target)) el.classList.add('active');
    else el.classList.remove('active');
  });
}

export async function navigate(targetUrl, push = true) {
  if (cleanupRoute) {
    cleanupRoute();
    cleanupRoute = null;
  }
  const url = new URL(targetUrl, window.location.origin);
  if (push && url.pathname + url.search !== window.location.pathname + window.location.search) {
    window.history.pushState({}, '', url.pathname + url.search);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  markActiveNav(url.pathname);

  const p = url.pathname;
  if (p === '/' || p === '') {
    await renderHomePage(mainEl, navigate);
  } else if (p === '/browse') {
    await renderBrowsePage(mainEl, url.search);
  } else if (p === '/live') {
    cleanupRoute = await renderLivePage(mainEl);
  } else if (p.startsWith('/anime/')) {
    const slug = decodeURIComponent(p.slice('/anime/'.length)).split('/')[0];
    await renderAnimeDetailPage(mainEl, slug);
  } else if (p.startsWith('/watch/')) {
    const epId = decodeURIComponent(p.slice('/watch/'.length)).split('/')[0];
    cleanupRoute = await renderWatchPage(mainEl, epId, openAuthModal);
  } else if (p === '/admin') {
    await renderAdminPage(mainEl, openAuthModal, updateAuthAndLiveUi);
  } else {
    await renderHomePage(mainEl, navigate);
  }
  updateAuthAndLiveUi();
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-nav]');
  if (!link) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  navigate(link.getAttribute('data-nav') || link.getAttribute('href'));
});

window.addEventListener('popstate', () => {
  navigate(window.location.pathname + window.location.search, false);
});

async function boot() {
  try {
    const me = await apiFetch('/api/auth/me');
    state.user = me.user || null;
    state.demoMode = Boolean(me.demo_mode);
    state.demoHint = me.demo_hint || null;
    state.storageMode = me.mode || 'sqlite-demo';
  } catch {
    // ignore
  }
  updateAuthAndLiveUi();
  await navigate(window.location.pathname + window.location.search, false);
}

boot();
