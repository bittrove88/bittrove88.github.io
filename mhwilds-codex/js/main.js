/**
 * js/main.js — Application Bootstrap
 * - Single-file assets/icons.svg fetch -> DOMParser inline <svg hidden> injection
 * - Error Safe Mode with guaranteed emergency localStorage JSON backup
 * - Dynamic import() for secondary views/modals to keep initial bundle lightweight
 */

import { Store, KEY_STATE } from './store.js?v=2.1.0';
import { loadGameData } from './dataLoader.js?v=2.1.0';
import { Router } from './router.js?v=2.1.0';
import { ToastManager } from './components/toast.js?v=2.1.0';
import { aggregateRequirements } from './calculator.js?v=2.1.0';
import { hubView } from './views/hubView.js?v=2.1.0';
import { progressView } from './views/progressView.js?v=2.1.0';
import { equipmentView } from './views/equipmentView.js?v=2.1.0';
import { layeredView } from './views/layeredView.js?v=2.1.0';
import { monsterView } from './views/monsterView.js?v=2.1.0';
import { huntingView } from './views/huntingView.js?v=2.1.0';
import { mountSettingsView } from './views/settingsView.js?v=2.1.0';
import { esc, ic } from './utils/dom.js';
import { initAllSheetSwipes } from './utils/sheetSwipe.js?v=2.1.0';

const settingsRoute = {
  id: 'settings',
  label: '設定',
  icon: 'ic-settings',
  order: 99,
  mount(container, ctx) {
    return mountSettingsView(container, ctx);
  }
};

async function injectSvgSprite(version) {
  try {
    const url = new URL('./assets/icons.svg', document.baseURI);
    if (version) url.searchParams.set('v', version);
    const res = await fetch(url);
    if (!res.ok) return;
    const text = await res.text();
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return;
    const svg = doc.documentElement;
    if (svg && svg.tagName.toLowerCase() === 'svg') {
      const imported = document.importNode(svg, true);
      imported.style.display = 'none';
      imported.setAttribute('aria-hidden', 'true');
      document.body.prepend(imported);
    }
  } catch {}
}

function renderErrorSafeMode(err) {
  const main = document.getElementById('main-view');
  if (!main) return;
  main.innerHTML = `
    <div class="error-safe-box" role="alert">
      <div style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:16px;">
        データ読込エラー（セーフモード起動）
      </div>
      <p style="font-size:13px;">攻略データJSONの読込または構文解析に失敗しました。個人進捗データは保護されており、下から緊急バックアップできます。</p>
      <pre style="padding:10px;background:var(--bg-subtle);border-radius:4px;overflow-x:auto;font-size:12px;margin:0;">ファイル: ${esc(err?.filePath || '不明')}\nエラー: ${esc(err?.message || String(err))}</pre>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn-primary" id="safe-emergency-backup">個人進捗を緊急バックアップ (JSON)</button>
        <button type="button" class="btn-outline" id="safe-reload">再読込</button>
      </div>
    </div>
  `;
  document.getElementById('safe-emergency-backup')?.addEventListener('click', () => {
    const raw = localStorage.getItem(KEY_STATE) || '{}';
    const blob = new Blob([raw], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mhwilds-codex-emergency-backup-${Date.now()}.json`;
    a.click();
  });
  document.getElementById('safe-reload')?.addEventListener('click', () => location.reload());
}

function buildNavChrome(coreViews) {
  const sideList = document.getElementById('side-nav-list');
  const bottomNav = document.getElementById('bottom-nav');

  if (sideList) {
    sideList.innerHTML = coreViews.map((v) => `
      <button type="button" class="side-nav-btn" data-route="${v.id}">
        ${ic(v.icon, 20)}
        <span class="nav-label">${esc(v.label)}</span>
        ${v.id === 'hunting' ? '<span class="side-nav-badge" id="side-hunt-badge" hidden>0</span>' : ''}
      </button>
    `).join('');
  }

  if (bottomNav) {
    const shortLabels = { hub: 'ホーム', progress: 'クエ', equipment: '装備', layered: '重ね着', monsters: '図鑑', hunting: '狩場' };
    bottomNav.innerHTML = coreViews.map((v) => `
      <button type="button" class="bottom-nav-btn" data-route="${v.id}">
        ${ic(v.icon, 20)}
        <span>${shortLabels[v.id] || esc(v.label)}</span>
        ${v.id === 'hunting' ? '<span class="bottom-nav-badge" id="bottom-hunt-badge" hidden>0</span>' : ''}
      </button>
    `).join('');
  }
}

async function boot() {
  if (location.protocol === 'file:') return;

  const store = new Store();
  const toast = new ToastManager(document.getElementById('undo-toast'));
  const coreViews = [hubView, progressView, equipmentView, layeredView, monsterView, huntingView];
  const allRoutes = [...coreViews, settingsRoute];

  buildNavChrome(coreViews);

  let data;
  try {
    data = await loadGameData(store.state.basePackId, store.state.enabledAddons, store.pack.customData);
    await injectSvgSprite(data.registry?.buildVersion);
  } catch (err) {
    renderErrorSafeMode(err);
    return;
  }

  const ctx = {
    store,
    toast,
    get data() { return data; },
    router: null,
    openMaterials: () => ctx.router?.navigate('hunting'),
    reloadData: async () => {
      data = await loadGameData(store.state.basePackId, store.state.enabledAddons, store.pack.customData);
      syncChrome();
      ctx.router.renderCurrent();
    }
  };

  const router = new Router(document.getElementById('main-view'), allRoutes, () => ctx);
  ctx.router = router;

  const syncChrome = () => {
    const warnBar = document.getElementById('storage-warn-bar');
    if (warnBar) warnBar.hidden = !store.storageFailed;

    const reqs = aggregateRequirements(data, store.pack, 'all');
    const count = reqs.totalHuntingGrounds > 0 ? reqs.totalHuntingGrounds : reqs.totalTargets;
    for (const id of ['bottom-hunt-badge', 'side-hunt-badge']) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.hidden = count <= 0;
      el.textContent = String(count);
    }
  };

  // Global nav & utility triggers
  document.addEventListener('click', (e) => {
    const routeBtn = e.target.closest('[data-route]');
    if (routeBtn) { router.navigate(routeBtn.dataset.route); return; }
    if (e.target.closest('#storage-export-now')) {
      const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `mhwilds-codex-backup-${Date.now()}.json`;
      a.click();
    }
  });

  initAllSheetSwipes();
  syncChrome();
  store.subscribe(syncChrome);
  router.start();
}

boot();
