/**
 * js/main.js — Application Bootstrap
 * - Single-file assets/icons.svg fetch -> DOMParser inline <svg hidden> injection
 * - Error Safe Mode with guaranteed emergency localStorage JSON backup
 * - Dynamic import() for secondary views/modals to keep initial gzip <52KB
 */

import { Store, KEY_STATE } from './store.js?v=1.5.0';
import { loadGameData, findOrphanedIds } from './dataLoader.js';
import { Router } from './router.js?v=1.5.0';
import { ToastManager } from './components/toast.js?v=1.5.0';
import { MaterialPanelController } from './components/materialDrawer.js?v=1.5.0';
import { hubView } from './views/hubView.js?v=1.5.0';
import { esc, ic } from './utils/dom.js';
import { initAllSheetSwipes } from './utils/sheetSwipe.js?v=1.5.0';

const lazyRoute = (id, label, icon, order, loader, exportName) => ({
  id, label, icon, order,
  async mount(container, ctx) {
    const mod = await loader();
    return mod[exportName].mount(container, ctx);
  }
});

const progressView = lazyRoute('progress', 'クエスト＆進捗', 'ic-list-checks', 2, () => import('./views/progressView.js?v=1.5.0'), 'progressView');
const equipmentView = lazyRoute('equipment', '装備コレクション', 'ic-shield', 3, () => import('./views/equipmentView.js?v=1.5.0'), 'equipmentView');
const layeredView = lazyRoute('layered', '重ね着コーデ', 'ic-sparkle', 4, () => import('./views/layeredView.js?v=1.5.0'), 'layeredView');
const monsterView = lazyRoute('monsters', 'モンスター図鑑', 'ic-book-open', 5, () => import('./views/monsterView.js?v=1.5.0'), 'monsterView');

const settingsRoute = {
  id: 'settings',
  label: '設定',
  icon: 'ic-settings',
  order: 99,
  async mount(container, ctx) {
    const { mountSettingsView } = await import('./views/settingsView.js?v=1.5.0');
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
      <p style="font-size:13px;">攻略データJSONの読込または構文解析に失敗しました。Git編集時のカンマ抜け等をご確認ください。個人進捗データは保護されており、下から緊急バックアップできます。</p>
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
      </button>
    `).join('');
  }

  if (bottomNav) {
    const shortLabels = { hub: 'ホーム', progress: 'クエ', equipment: '装備', layered: '重ね着', monsters: '図鑑' };
    bottomNav.innerHTML = coreViews.map((v) => `
      <button type="button" class="bottom-nav-btn" data-route="${v.id}">
        ${ic(v.icon, 20)}
        <span>${shortLabels[v.id] || esc(v.label)}</span>
      </button>
    `).join('') + `
      <button type="button" class="bottom-nav-btn" data-action="open-materials" aria-label="おすすめの狩場">
        ${ic('ic-target', 20)}
        <span>狩場</span>
        <span class="bottom-nav-badge" id="bottom-mat-badge" hidden>0</span>
      </button>
    `;
  }
}

async function boot() {
  if (location.protocol === 'file:') return;

  const store = new Store();
  const toast = new ToastManager(document.getElementById('undo-toast'));
  const coreViews = [hubView, progressView, equipmentView, layeredView, monsterView];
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
    openMaterials: () => materialPanel.openDrawer(),
    openTips: async (tab = 'meals') => {
      const { openQuickTipsModal } = await import('./views/quickTipsModal.js');
      openQuickTipsModal(ctx, tab);
    },
    reloadData: async () => {
      data = await loadGameData(store.state.basePackId, store.state.enabledAddons, store.pack.customData);
      materialPanel.render();
      syncChrome();
      ctx.router.renderCurrent();
    }
  };

  const materialPanel = new MaterialPanelController(ctx);
  const router = new Router(document.getElementById('main-view'), allRoutes, () => ctx);
  ctx.router = router;

  const syncChrome = () => {
    const on = store.state.settings.spoilerFilterEnabled;
    const renderStageFilterBtn = (el) => {
      if (!el) return;
      el.setAttribute('aria-pressed', String(on));
      el.innerHTML = on
        ? `${ic('ic-sliders', 14)} <span class="spoiler-label">進行度絞込</span>`
        : `${ic('ic-sliders', 14)} <span class="spoiler-label">全装備表示</span>`;
    };
    renderStageFilterBtn(document.getElementById('mobile-spoiler-btn'));
    renderStageFilterBtn(document.getElementById('side-spoiler-btn'));

    // Storage fallback warning bar (min-height 44px)
    const warnBar = document.getElementById('storage-warn-bar');
    if (warnBar) warnBar.hidden = !store.storageFailed;

    // Settings notice dot (orphaned IDs or Git-graduated local custom items)
    const hasNotice = findOrphanedIds(data, store.pack).length > 0 || (data.graduatedCustomIds?.length || 0) > 0;
    document.querySelectorAll('#mobile-settings-btn .notice-dot, #side-settings-btn .notice-dot').forEach((d) => {
      d.hidden = !hasNotice;
    });

    // Tablet FAB visibility (768-1199px handled via CSS)
    const fab = document.getElementById('tablet-mat-fab');
    if (fab) fab.hidden = false;

    materialPanel.render();
  };

  // Global nav & utility triggers
  document.addEventListener('click', (e) => {
    const routeBtn = e.target.closest('button[data-route]');
    if (routeBtn) { router.navigate(routeBtn.dataset.route); return; }
    const actBtn = e.target.closest('button[data-action]');
    if (actBtn) {
      if (actBtn.dataset.action === 'open-materials') ctx.openMaterials();
      if (actBtn.dataset.action === 'open-tips') ctx.openTips('meals');
      return;
    }
    if (e.target.closest('#mobile-spoiler-btn, #side-spoiler-btn')) {
      store.mutate((s) => { s.settings.spoilerFilterEnabled = !s.settings.spoilerFilterEnabled; });
      toast.showSimple(store.state.settings.spoilerFilterEnabled ? '現在進行度で作れる装備に自動絞り込み ON' : '全ステージの武器・装備を表示中');
      return;
    }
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
