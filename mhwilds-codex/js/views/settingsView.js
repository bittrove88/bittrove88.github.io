/**
 * js/views/settingsView.js — Slim, Reliable Settings View
 * 1. Display & Playstyle (Theme, Hunter Body Type, T1/T2 Armor Design Toggle, Onboarding)
 * 2. Backup & Restore (Simple JSON Save / Restore with confirmation)
 * 3. Reset (2-step safe reset)
 */

import { esc } from '../utils/dom.js';

function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export async function mountSettingsView(container, ctx) {
  const { store, signal, toast } = ctx;
  let confirmReset = false;
  let pendingRestoreObj = null;
  let pendingRestoreName = '';

  const render = () => {
    const s = store.state;
    const pack = store.pack;
    const isMale = pack.profile.hunterBodyType === 'male';

    container.innerHTML = `
      <div class="page-head">
        <h1 class="page-title">設定</h1>
      </div>

      <!-- 1. Display & Playstyle -->
      <section class="settings-sec">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">1. 表示・プレイスタイル</h2></div>
        <div class="setting-row">
          <div>
            <strong>テーマ配色</strong>
            <div class="muted" style="font-size:12px;">黒曜ダーク / 生成り石紙ライト</div>
          </div>
          <div class="seg-group">
            <button type="button" class="seg-btn" data-st="theme" data-val="dark" aria-pressed="${s.settings.theme === 'dark'}">ダーク</button>
            <button type="button" class="seg-btn" data-st="theme" data-val="light" aria-pressed="${s.settings.theme === 'light'}">ライト</button>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <strong>ハンタータイプ（女性 / 男性）</strong>
            <div class="muted" style="font-size:12px;">重ね着カタログの表示とコーデ追加の初期タイプを切り替え</div>
          </div>
          <div class="seg-group">
            <button type="button" class="seg-btn" data-st="body-type" data-val="female" aria-pressed="${!isMale}">♀ 女性</button>
            <button type="button" class="seg-btn" data-st="body-type" data-val="male" aria-pressed="${isMale}">♂ 男性</button>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <strong>防具デザイン2種（T1 / T2）個別管理</strong>
            <div class="muted" style="font-size:12px;">上位防具の所持チェックをタイプ1・2別々に記録</div>
          </div>
          <button type="button" class="choice-btn" data-st="toggle-dt" aria-pressed="${Boolean(s.settings.trackArmorDesignTypes)}">${s.settings.trackArmorDesignTypes ? 'ON' : 'OFF'}</button>
        </div>
        <div>
          <button type="button" class="btn-outline" data-st="reopen-ticket">初回セットアップを再表示</button>
        </div>
      </section>

      <!-- 2. Simple Backup & Restore -->
      <section class="settings-sec">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">2. バックアップ・復元</h2></div>
        <div class="muted" style="font-size:12px;">機種変更やブラウザ整理前のデータ退避用（JSON形式）</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-primary" data-st="export-state">JSONバックアップを保存</button>
          <label class="btn-outline" style="cursor:pointer;">
            JSONファイルから復元
            <input type="file" accept=".json,application/json" id="backup-file-input" hidden>
          </label>
        </div>
        ${pendingRestoreObj ? `
          <div class="part-break-strip" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div><strong>${esc(pendingRestoreName || 'バックアップJSON')}</strong> を読み込みました。現在の進捗・装備記録を上書き復元しますか？</div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn-outline" style="flex:1;" data-st="restore-cancel">キャンセル</button>
              <button type="button" class="btn-primary" style="flex:1;" data-st="restore-confirm">復元を実行</button>
            </div>
          </div>
        ` : ''}
      </section>

      <!-- 3. Reset -->
      <section class="settings-sec" style="border-bottom:0;">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">3. データ初期化</h2></div>
        <div>
          ${confirmReset ? `
            <div class="part-break-strip" style="flex-direction:column;align-items:stretch;gap:8px;">
              <div>全進捗・装備記録・お気に入り・メモを初期状態に戻します。よろしいですか？</div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn-outline" style="flex:1;" data-st="reset-cancel">キャンセル</button>
                <button type="button" class="btn-outline btn-danger" style="flex:1;font-weight:700;" data-st="reset-exec">本当に初期化する</button>
              </div>
            </div>
          ` : '<button type="button" class="btn-outline btn-danger" data-st="reset-ask">個人データを初期化...</button>'}
        </div>
        <div style="padding-top:12px;border-top:1px solid var(--border-hairline);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span class="muted" style="font-size:12px;">Bittrove 掲載サイト</span>
          <a class="btn-outline btn-sm" href="/catalog/#mhwilds-codex" style="text-decoration:none;">カタログへ戻る →</a>
        </div>
      </section>
    `;
  };

  render();
  store.subscribe(render, signal);

  container.addEventListener('change', async (e) => {
    if (e.target.id !== 'backup-file-input') return;
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.packs) {
        throw new Error('有効なバックアップJSON形式ではありません');
      }
      pendingRestoreObj = parsed;
      pendingRestoreName = file.name;
      render();
    } catch (err) {
      pendingRestoreObj = null;
      pendingRestoreName = '';
      toast.showSimple(err.message || 'JSONの読み込みに失敗しました', 4500);
    }
    e.target.value = '';
  }, { signal });

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-st]');
    if (!btn) return;
    const act = btn.dataset.st;

    if (act === 'theme') {
      const val = btn.dataset.val;
      store.mutate((s) => { s.settings.theme = val; });
      toast.showSimple(`テーマを「${val === 'light' ? 'ライト' : 'ダーク'}」に変更しました`);
      return;
    }
    if (act === 'body-type') {
      const val = btn.dataset.val;
      store.mutate((_, p) => { p.profile.hunterBodyType = val; });
      toast.showSimple(`ハンタータイプを「${val === 'male' ? '♂ 男性' : '♀ 女性'}」に変更しました`);
      return;
    }
    if (act === 'toggle-dt') {
      store.mutate((s) => { s.settings.trackArmorDesignTypes = !s.settings.trackArmorDesignTypes; });
      toast.showSimple(`防具T1/T2個別管理を ${store.state.settings.trackArmorDesignTypes ? 'ON' : 'OFF'} にしました`);
      return;
    }
    if (act === 'reopen-ticket') {
      store.mutate((_, p) => { p.profile.onboardingDone = false; });
      ctx.router.navigate('hub');
      return;
    }
    if (act === 'export-state') {
      downloadJson(`mhwilds-codex-backup-${new Date().toISOString().slice(0, 10)}.json`, store.state);
      toast.showSimple('バックアップJSONを保存しました');
      return;
    }
    if (act === 'restore-cancel') {
      pendingRestoreObj = null;
      pendingRestoreName = '';
      render();
      return;
    }
    if (act === 'restore-confirm' && pendingRestoreObj) {
      try {
        store.importState(pendingRestoreObj, 'replace');
        pendingRestoreObj = null;
        pendingRestoreName = '';
        await ctx.reloadData();
        toast.showSimple('バックアップから復元しました');
      } catch (err) {
        toast.showSimple(err.message || '復元に失敗しました', 5000);
      }
      return;
    }
    if (act === 'reset-ask') { confirmReset = true; render(); return; }
    if (act === 'reset-cancel') { confirmReset = false; render(); return; }
    if (act === 'reset-exec') {
      store.resetAll();
      confirmReset = false;
      await ctx.reloadData();
      toast.showSimple('個人データを初期化しました');
    }
  }, { signal });
}
