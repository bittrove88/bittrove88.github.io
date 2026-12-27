/**
 * js/views/settingsView.js — Dynamically imported 4-Section Settings & Customization View
 * 1. Display & Playstyle (Theme, Spoiler default, Layered T1/T2)
 * 2. Addons & Quick Custom Equipment Add (+ my-addon.json export & Git-graduated cleanup)
 * 3. Device Sync & Backup (MHWZ1:/MHWJ1: Sync Code, Deterministic Smart Merge vs Full Restore)
 * 4. Data Maintenance (Orphaned IDs review & 2-step Reset)
 */

import { esc, ic } from '../utils/dom.js';
import { encodeSyncCode, decodeSyncCode } from '../utils/syncCodec.js';
import { findOrphanedIds } from '../dataLoader.js';

function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export async function mountSettingsView(container, ctx) {
  const { store, data, signal, toast } = ctx;
  let confirmReset = false;
  let pendingReplaceObj = null;
  let syncCodeOut = '';
  let syncTooLong = false;

  const render = () => {
    const s = store.state;
    const pack = store.pack;
    const orphans = findOrphanedIds(data, pack);
    const graduated = data.graduatedCustomIds || [];
    const addons = (data.registry?.addons || []).filter((a) => a.targetBasePackId === s.basePackId);

    container.innerHTML = `
      <h1 style="margin-bottom:4px;">設定・カスタマイズ</h1>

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
            <strong>作れる武器・装備の自動フィルター（現在進行度まで）</strong>
            <div class="muted" style="font-size:12px;">ONで現在のストーリー進行度で作れる武器・防具に自動絞込（ストーリーやモンスターは隠しません）</div>
          </div>
          <button type="button" class="choice-btn" data-st="toggle-spoiler" aria-pressed="${s.settings.spoilerFilterEnabled}">${s.settings.spoilerFilterEnabled ? 'ON（進行度絞込）' : 'OFF（全装備表示）'}</button>
        </div>
        <div class="setting-row">
          <div>
            <strong>ハンタータイプ（女性 / 男性）</strong>
            <div class="muted" style="font-size:12px;">重ね着カタログの表示・コーデ追加の初期タイプを切り替え（重ね着画面でも切替可）</div>
          </div>
          <div class="seg-group">
            <button type="button" class="seg-btn" data-st="body-type" data-val="female" aria-pressed="${pack.profile.hunterBodyType !== 'male'}">♀ 女性</button>
            <button type="button" class="seg-btn" data-st="body-type" data-val="male" aria-pressed="${pack.profile.hunterBodyType === 'male'}">♂ 男性</button>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <strong>重ね着デザイン2種（タイプ1 / 2）個別管理</strong>
            <div class="muted" style="font-size:12px;">上位防具の見た目コンプ向け（ONで2ドット表示）</div>
          </div>
          <button type="button" class="choice-btn" data-st="toggle-dt" aria-pressed="${s.settings.trackArmorDesignTypes}">${s.settings.trackArmorDesignTypes ? 'ON' : 'OFF'}</button>
        </div>
        <div>
          <button type="button" class="btn-outline" data-st="reopen-ticket">初回10秒セットアップを再表示</button>
        </div>
      </section>

      <!-- 2. Addons & Quick Custom Equipment -->
      <section class="settings-sec">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">2. 拡張アドオン＆クイックカスタム</h2></div>
        ${addons.map((a) => {
          const on = (s.enabledAddons || []).includes(a.id);
          return `
            <div class="setting-row">
              <div>
                <strong>${esc(a.title)}</strong> <span class="pill">${esc(a.format || 'single-file')}</span>
                <div class="muted" style="font-size:12px;">${esc(a.description || a.path)}</div>
              </div>
              <button type="button" class="choice-btn" data-st="toggle-addon" data-id="${esc(a.id)}" aria-pressed="${on}">${on ? '有効' : '無効'}</button>
            </div>
          `;
        }).join('')}

        ${graduated.length ? `
          <div class="part-break-strip" style="border-left-color:var(--status-target);background:var(--bg-subtle);">
            <div style="flex:1;">Git反映済みのローカルカスタム ${graduated.length} 件を検知しました。重複を整理できます。</div>
            <button type="button" class="btn-primary btn-sm" data-st="clean-graduated">整理する</button>
          </div>
        ` : ''}

        <form id="quick-custom-form" style="display:flex;flex-direction:column;gap:8px;padding:10px;background:var(--bg-surface);border-left:2px solid var(--border-control);">
          <strong style="font-size:13px;">クイックカスタム武器を追加（ローカル保存）</strong>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input type="text" class="field-input" name="name" placeholder="装備名（例：独自カスタム大剣）" required>
            <select class="field-select" name="weaponType">
              ${data.meta.weaponTypes.map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}
            </select>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
            <input type="number" class="field-input tnum" name="attack" value="220" placeholder="攻撃">
            <select class="field-select" name="element">
              <option value="">無属性</option>
              <option value="fire">火</option><option value="water">水</option>
              <option value="thunder">雷</option><option value="ice">氷</option><option value="dragon">龍</option>
            </select>
            <input type="number" class="field-input tnum" name="rarity" value="8" min="1" max="12">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn-primary">＋ カスタム追加</button>
            <button type="button" class="btn-outline" data-st="export-addon">my-addon.json を書き出す（Git還元用）</button>
          </div>
        </form>
      </section>

      <!-- 3. Device Sync & Backup -->
      <section class="settings-sec">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">3. 端末同期・バックアップ</h2></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-primary" data-st="gen-sync">${ic('ic-copy', 16)} 1タップ同期コードをコピー</button>
          <button type="button" class="btn-outline" data-st="export-state">JSONバックアップ保存</button>
        </div>
        ${syncCodeOut ? `
          <div>
            ${syncTooLong ? '<div class="muted" style="font-size:12px;color:var(--status-alert-txt);margin-bottom:4px;">4,000文字を超えています。メッセージアプリで途切れる場合はJSONファイル書き出しを推奨します。</div>' : ''}
            <textarea class="field-textarea tnum" readonly style="font-size:11px;min-height:60px;">${esc(syncCodeOut)}</textarea>
          </div>
        ` : ''}

        <div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;">
          <label>
            <span class="ticket-label">別端末の同期コード（MHWZ1:/MHWJ1:）またはJSONを貼り付けて取込</span>
            <textarea class="field-textarea" id="sync-import-input" placeholder="MHWZ1:... または JSONファイル内容"></textarea>
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-primary" data-st="import-merge">スマートマージ（推奨・非破壊）</button>
            <button type="button" class="btn-outline btn-danger" data-st="import-replace-ask">完全復元（上書き）</button>
            <label class="btn-outline" style="cursor:pointer;">
              ファイルから読込
              <input type="file" accept=".json,application/json" id="sync-file-input" hidden>
            </label>
          </div>
          ${pendingReplaceObj ? `
            <div class="part-break-strip" style="flex-direction:column;align-items:stretch;gap:8px;">
              <div>現在のデータは自動で事前退避されますが、画面上の進捗をすべて上書きします。よろしいですか？</div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn-outline" style="flex:1;" data-st="import-replace-cancel">キャンセル</button>
                <button type="button" class="btn-outline btn-danger" style="flex:1;font-weight:700;" data-st="import-replace-confirm">上書き復元を実行</button>
              </div>
            </div>
          ` : ''}
        </div>
      </section>

      <!-- 4. Maintenance & Reset -->
      <section class="settings-sec" style="border-bottom:0;">
        <div class="sec-head" style="padding-top:4px;"><h2 class="sec-title">4. データ保守・孤立ID・初期化</h2></div>
        <div class="setting-row">
          <div>
            <strong>孤立ID（マスター未存在ID）: <span class="tnum">${orphans.length}</span> 件</strong>
            <div class="muted" style="font-size:12px;">アドオン一時OFF中のIDは安全に保護され集計から除外されます</div>
          </div>
          ${orphans.length ? '<button type="button" class="btn-outline btn-sm" data-st="clean-orphans">孤立IDを整理</button>' : ''}
        </div>
        <div style="padding-top:8px;">
          ${confirmReset ? `
            <div class="part-break-strip" style="flex-direction:column;align-items:stretch;gap:8px;">
              <div>全進捗・装備記録・メモを初期化します（事前自動バックアップあり）。</div>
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

  container.addEventListener('submit', async (e) => {
    if (e.target.id !== 'quick-custom-form') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const elType = String(fd.get('element') || '');
    const newWpn = {
      id: `custom_wpn_${Date.now().toString(36)}`,
      name: String(fd.get('name') || '').trim(),
      weaponType: String(fd.get('weaponType') || 'great_sword'),
      unlockStage: 'ch1',
      rank: 'high',
      rarity: Number(fd.get('rarity') || 8),
      attack: Number(fd.get('attack') || 200),
      affinity: 0,
      element: elType ? { type: elType, value: 300 } : null,
      sharpness: { color: 'white', length: 'medium' },
      spec: { tag: 'カスタム' },
      slots: [3, 2, 1],
      weaponSkills: [],
      parentId: null,
      upgradeMaterials: [{ materialId: 'mat_arkveld_chain', qty: 2 }],
      craftMaterials: null
    };
    store.mutate((_, p) => { p.customData.weapons.push(newWpn); });
    await ctx.reloadData();
    toast.showSimple(`カスタム武器「${newWpn.name}」を追加しました`);
  }, { signal });

  container.addEventListener('change', async (e) => {
    if (e.target.id !== 'sync-file-input') return;
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const area = container.querySelector('#sync-import-input');
    if (area) area.value = text;
    toast.showSimple('ファイルを読み込みました。「スマートマージ」または「完全復元」を押してください');
  }, { signal });

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-st]');
    if (!btn) return;
    const act = btn.dataset.st;

    if (act === 'theme') { store.mutate((s) => { s.settings.theme = btn.dataset.val; }); return; }
    if (act === 'body-type') {
      const val = btn.dataset.val;
      store.mutate((_, p) => { p.profile.hunterBodyType = val; });
      toast.showSimple(`重ね着表示タイプを「${val === 'male' ? '男性' : (val === 'female' ? '女性' : 'すべて')}」に変更しました`);
      return;
    }
    if (act === 'toggle-spoiler') { store.mutate((s) => { s.settings.spoilerFilterEnabled = !s.settings.spoilerFilterEnabled; }); return; }
    if (act === 'toggle-dt') { store.mutate((s) => { s.settings.trackArmorDesignTypes = !s.settings.trackArmorDesignTypes; }); return; }
    if (act === 'reopen-ticket') {
      store.mutate((_, p) => { p.profile.onboardingDone = false; });
      ctx.router.navigate('hub');
      return;
    }
    if (act === 'toggle-addon') {
      const id = btn.dataset.id;
      store.mutate((s) => {
        const set = new Set(s.enabledAddons || []);
        if (set.has(id)) set.delete(id); else set.add(id);
        s.enabledAddons = [...set];
      });
      await ctx.reloadData();
      toast.showSimple('アドオン設定を反映しました');
      return;
    }
    if (act === 'clean-graduated') {
      const gradIds = new Set((data.graduatedCustomIds || []).map((g) => g.id));
      store.mutate((_, p) => {
        for (const k of Object.keys(p.customData)) {
          if (Array.isArray(p.customData[k])) {
            p.customData[k] = p.customData[k].filter((x) => !gradIds.has(x.id));
          }
        }
      });
      await ctx.reloadData();
      toast.showSimple('Git反映済みのローカル重複カスタムを整理しました');
      return;
    }
    if (act === 'export-addon') {
      downloadJson('my-addon.json', {
        addonId: 'my-custom',
        targetBasePackId: store.state.basePackId,
        description: 'ブラウザから書き出した個人カスタムアドオン',
        ...store.pack.customData
      });
      toast.showSimple('my-addon.json を書き出しました');
      return;
    }
    if (act === 'gen-sync') {
      const { code, tooLong } = await encodeSyncCode(store.state);
      syncCodeOut = code;
      syncTooLong = tooLong;
      try { await navigator.clipboard.writeText(code); } catch {}
      render();
      toast.showSimple(`同期コード（${code.length}文字）をコピーしました`);
      return;
    }
    if (act === 'export-state') {
      downloadJson(`mhwilds-codex-backup-${new Date().toISOString().slice(0, 10)}.json`, store.state);
      toast.showSimple('バックアップJSONを保存しました');
      return;
    }
    if (act === 'import-merge' || act === 'import-replace-ask') {
      const raw = container.querySelector('#sync-import-input')?.value || '';
      try {
        const obj = await decodeSyncCode(raw);
        if (act === 'import-merge') {
          store.importState(obj, 'merge');
          await ctx.reloadData();
          toast.showSimple('スマートマージが完了しました');
        } else {
          pendingReplaceObj = obj;
          render();
        }
      } catch (err) {
        toast.showSimple(err.message || '読み込みに失敗しました', 5000);
      }
      return;
    }
    if (act === 'import-replace-cancel') { pendingReplaceObj = null; render(); return; }
    if (act === 'import-replace-confirm' && pendingReplaceObj) {
      try {
        store.importState(pendingReplaceObj, 'replace');
        pendingReplaceObj = null;
        await ctx.reloadData();
        toast.showSimple('完全復元が完了しました');
      } catch (err) {
        toast.showSimple(err.message, 5000);
      }
      return;
    }
    if (act === 'clean-orphans') {
      const orphans = findOrphanedIds(data, store.pack);
      const prev = structuredClone(store.state);
      store.mutate((_, p) => {
        for (const o of orphans) {
          if (o.bucket === 'ownedIds') p.equipment.ownedIds = p.equipment.ownedIds.filter((x) => x !== o.id);
          if (o.bucket === 'wishlist') delete p.equipment.wishlist[o.id];
          if (o.bucket === 'charmProgress') delete p.equipment.charmProgress[o.id];
          if (o.bucket === 'decorations') delete p.equipment.decorations[o.id];
        }
      });
      toast.showUndo(`孤立ID ${orphans.length} 件を整理しました`, { onUndo: () => store.restoreSnapshot(prev) });
      return;
    }
    if (act === 'reset-ask') { confirmReset = true; render(); return; }
    if (act === 'reset-cancel') { confirmReset = false; render(); return; }
    if (act === 'reset-exec') {
      confirmReset = false;
      store.resetAll();
      await ctx.reloadData();
      toast.showSimple('個人データを初期化しました');
    }
  }, { signal });
}
