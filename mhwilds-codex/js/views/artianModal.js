/**
 * js/views/artianModal.js — Artian / Gogmazios Artian Builder Modal
 * - Supports all 5 Elements + 4 Status Ailments (麻痺/爆破/毒/睡眠) + 無
 * - 1-tap popular presets (攻4斬1 / 攻3斬2 / 属4斬1 / 会心特化 / 弾強化) + Clear buttons
 * - 1-tap Duplicate Target -> Owned + Safe Undo Delete + AbortController cleanup
 */

import { esc, ic } from '../utils/dom.js';

const BONUS_OPTS = [
  { id: 'attack', label: '基礎攻撃' },
  { id: 'affinity', label: '会心率' },
  { id: 'element', label: '属性強化' },
  { id: 'sharpness', label: '斬れ味' },
  { id: 'ammo', label: '装填数' }
];
const PART_OPTS = [
  { id: 'attack', label: '攻撃パーツ' },
  { id: 'affinity', label: '会心パーツ' }
];
const ELEMS = [
  { id: 'fire', label: '火' },
  { id: 'water', label: '水' },
  { id: 'thunder', label: '雷' },
  { id: 'ice', label: '氷' },
  { id: 'dragon', label: '龍' },
  { id: 'paralysis', label: '麻痺' },
  { id: 'blast', label: '爆破' },
  { id: 'poison', label: '毒' },
  { id: 'sleep', label: '睡眠' },
  { id: '', label: '無' }
];
const PRESETS = [
  { id: 'atk4shp1', label: '攻4斬1', parts: ['attack', 'attack', 'attack'], bonuses: ['attack', 'attack', 'attack', 'attack', 'sharpness'] },
  { id: 'atk3shp2', label: '攻3斬2', parts: ['attack', 'attack', 'attack'], bonuses: ['attack', 'attack', 'attack', 'sharpness', 'sharpness'] },
  { id: 'ele4shp1', label: '属4斬1', parts: ['attack', 'attack', 'attack'], bonuses: ['element', 'element', 'element', 'element', 'sharpness'] },
  { id: 'aff_bal',  label: '会心軸', parts: ['affinity', 'affinity', 'attack'], bonuses: ['attack', 'attack', 'affinity', 'affinity', 'sharpness'] },
  { id: 'gunner',   label: '装填軸', parts: ['attack', 'attack', 'attack'], bonuses: ['attack', 'attack', 'attack', 'ammo', 'ammo'] }
];

export function openArtianModal(ctx, editId = null) {
  const { store, data, toast } = ctx;
  const dialog = document.getElementById('artian-dialog');
  const existing = editId ? (store.pack.equipment.artianItems || []).find((a) => a.id === editId) : null;
  const defaultWpn = store.pack.profile.favoriteWeapons?.[0] || store.pack.profile.primaryWeapon || 'great_sword';

  let draft = existing ? structuredClone(existing) : {
    id: `art_${Date.now().toString(36)}`,
    name: '',
    weaponType: defaultWpn,
    tier: 'r8',
    status: 'target',
    element: 'paralysis',
    parts: ['attack', 'attack', 'attack'],
    bonuses: ['attack', 'attack', 'attack', 'attack', 'sharpness'],
    seriesSkillId: '',
    groupSkillId: '',
    memo: ''
  };

  const seriesSkills = Object.entries(data.meta.skills || {}).filter(([, s]) => s.category === 'series');
  const groupSkills = Object.entries(data.meta.skills || {}).filter(([, s]) => s.category === 'group');

  const render = () => {
    const shortMap = Object.fromEntries(BONUS_OPTS.map((b) => [b.id, b.label.slice(0, 2)]));
    dialog.innerHTML = `
      <div class="mat-panel-head">
        <strong>${existing ? 'アーティア個体を編集' : 'アーティア個体を追加'}</strong>
        <button type="button" class="icon-btn" data-am="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
      </div>
      <div class="mat-panel-body">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="choice-btn" data-am="status" data-val="target" aria-pressed="${draft.status === 'target'}">★ 目標（理想個体）</button>
          <button type="button" class="choice-btn" data-am="status" data-val="owned" aria-pressed="${draft.status === 'owned'}">✓ 所有個体</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <label>
            <span class="form-label">武器種</span>
            <select class="field-select" id="am-wpn">
              ${data.meta.weaponTypes.map((w) => `<option value="${w.id}" ${w.id === draft.weaponType ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
            </select>
          </label>
          <label>
            <span class="form-label">ティア区分</span>
            <select class="field-select" id="am-tier">
              <option value="r8" ${draft.tier === 'r8' ? 'selected' : ''}>R8 アーティア</option>
              <option value="gog" ${draft.tier === 'gog' ? 'selected' : ''}>巨戟アーティア（TU4）</option>
              <option value="r7" ${draft.tier === 'r7' ? 'selected' : ''}>R7 アーティア</option>
              <option value="r6" ${draft.tier === 'r6' ? 'selected' : ''}>R6 アーティア</option>
            </select>
          </label>
        </div>

        <div>
          <span class="form-label">属性・状態異常</span>
          <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;">
            ${ELEMS.map((el) => `<button type="button" class="choice-btn" style="padding:0;min-height:38px;font-size:12px;" data-am="elem" data-val="${el.id}" aria-pressed="${draft.element === el.id}">${el.label}</button>`).join('')}
          </div>
        </div>

        <div>
          <span class="form-label">定番プリセット（1タップ入力）</span>
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${PRESETS.map((pr) => `<button type="button" class="btn-outline btn-sm" style="min-height:32px;font-size:11px;padding:0 8px;" data-am="preset" data-val="${pr.id}">${pr.label}</button>`).join('')}
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">
            <span class="form-label tnum" style="margin:0;">生産パーツ（${draft.parts.length}/3）</span>
            ${draft.parts.length ? '<button type="button" class="btn-outline btn-sm" style="min-height:26px;font-size:11px;padding:0 8px;" data-am="clear-parts">クリア</button>' : ''}
          </div>
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            ${[0, 1, 2].map((i) => draft.parts[i]
              ? `<button type="button" class="chip-state" style="flex:1;" data-am="rm-part" data-idx="${i}" data-state="owned">${esc(shortMap[draft.parts[i]] || draft.parts[i])} ×</button>`
              : `<span class="chip-state" style="flex:1;opacity:.4;">枠${i + 1}</span>`
            ).join('')}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            ${PART_OPTS.map((p) => `<button type="button" class="btn-outline btn-sm" style="min-height:38px;" data-am="add-part" data-val="${p.id}" ${draft.parts.length >= 3 ? 'disabled' : ''}>＋ ${p.label}</button>`).join('')}
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">
            <span class="form-label tnum" style="margin:0;">復元ボーナス（${draft.bonuses.length}/5）</span>
            ${draft.bonuses.length ? '<button type="button" class="btn-outline btn-sm" style="min-height:26px;font-size:11px;padding:0 8px;" data-am="clear-bonuses">クリア</button>' : ''}
          </div>
          <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-bottom:6px;">
            ${[0, 1, 2, 3, 4].map((i) => draft.bonuses[i]
              ? `<button type="button" class="chip-state" data-am="rm-bonus" data-idx="${i}" data-state="now">${esc(shortMap[draft.bonuses[i]] || draft.bonuses[i])}</button>`
              : `<span class="chip-state" style="opacity:.4;">${i + 1}</span>`
            ).join('')}
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;">
            ${BONUS_OPTS.map((b) => `<button type="button" class="btn-outline btn-sm" style="min-height:38px;" data-am="add-bonus" data-val="${b.id}" ${draft.bonuses.length >= 5 ? 'disabled' : ''}>＋ ${b.label}</button>`).join('')}
          </div>
        </div>

        ${draft.tier === 'gog' ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>
              <span class="form-label">巨戟シリーズスキル</span>
              <select class="field-select" id="am-series">
                <option value="">なし</option>
                ${seriesSkills.map(([id, s]) => `<option value="${id}" ${id === draft.seriesSkillId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </label>
            <label>
              <span class="form-label">巨戟グループスキル</span>
              <select class="field-select" id="am-group">
                <option value="">なし</option>
                ${groupSkills.map(([id, s]) => `<option value="${id}" ${id === draft.groupSkillId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </label>
          </div>
        ` : ''}

        <label>
          <span class="form-label">個体名（空欄なら自動命名）</span>
          <input type="text" class="field-input" id="am-name" value="${esc(draft.name)}" placeholder="例: 麻痺太刀（攻4斬1）">
        </label>
        <label>
          <span class="form-label">メモ（任意）</span>
          <input type="text" class="field-input" id="am-memo" value="${esc(draft.memo || '')}" placeholder="例: テーブル残り3回確認済">
        </label>

        <button type="button" class="btn-primary btn-full" data-am="save">保存する</button>

        ${existing && existing.status === 'target' ? `
          <button type="button" class="btn-outline btn-full" data-am="dup-owned">
            ${ic('ic-copy', 16)} この目標から「所有個体」を1タップ複製
          </button>
        ` : ''}

        ${existing ? `
          <div style="padding-top:12px;border-top:1px solid var(--border-hairline);">
            <button type="button" class="btn-outline btn-danger btn-full" data-am="delete">この個体を削除</button>
          </div>
        ` : ''}
      </div>
    `;
  };

  const ac = new AbortController();
  const cleanup = () => ac.abort();

  const onInput = (e) => {
    if (e.target.id === 'am-name') draft.name = e.target.value;
    if (e.target.id === 'am-memo') draft.memo = e.target.value;
  };
  const onChange = (e) => {
    if (e.target.id === 'am-wpn') draft.weaponType = e.target.value;
    if (e.target.id === 'am-tier') { draft.tier = e.target.value; render(); }
    if (e.target.id === 'am-series') draft.seriesSkillId = e.target.value;
    if (e.target.id === 'am-group') draft.groupSkillId = e.target.value;
  };
  const onClick = (e) => {
    if (e.target === dialog) { dialog.close(); return; }
    const btn = e.target.closest('button[data-am]');
    if (!btn) return;
    const act = btn.dataset.am;

    if (act === 'close') { dialog.close(); return; }
    if (act === 'status') { draft.status = btn.dataset.val; render(); return; }
    if (act === 'elem') { draft.element = btn.dataset.val; render(); return; }
    if (act === 'preset') {
      const pr = PRESETS.find((x) => x.id === btn.dataset.val);
      if (pr) {
        draft.parts = [...pr.parts];
        draft.bonuses = [...pr.bonuses];
        render();
      }
      return;
    }
    if (act === 'clear-parts') { draft.parts = []; render(); return; }
    if (act === 'clear-bonuses') { draft.bonuses = []; render(); return; }
    if (act === 'add-part' && draft.parts.length < 3) { draft.parts.push(btn.dataset.val); render(); return; }
    if (act === 'rm-part') { draft.parts.splice(Number(btn.dataset.idx), 1); render(); return; }
    if (act === 'add-bonus' && draft.bonuses.length < 5) { draft.bonuses.push(btn.dataset.val); render(); return; }
    if (act === 'rm-bonus') { draft.bonuses.splice(Number(btn.dataset.idx), 1); render(); return; }

    if (act === 'save') {
      const wName = data.meta.weaponTypes.find((w) => w.id === draft.weaponType)?.short || draft.weaponType;
      const eName = ELEMS.find((x) => x.id === draft.element)?.label || '';
      if (!draft.name.trim()) draft.name = `${eName}${wName}（${draft.tier === 'gog' ? '巨戟' : draft.tier.toUpperCase()}）`;
      store.mutate((_, p) => {
        const idx = p.equipment.artianItems.findIndex((x) => x.id === draft.id);
        if (idx >= 0) p.equipment.artianItems[idx] = structuredClone(draft);
        else p.equipment.artianItems.unshift(structuredClone(draft));
      });
      dialog.close();
      toast.showSimple(`${draft.name} を保存しました`);
      return;
    }

    if (act === 'dup-owned') {
      const copy = structuredClone(draft);
      copy.id = `art_${Date.now().toString(36)}`;
      copy.status = 'owned';
      copy.name = `${copy.name.replace(/（目標）|（所有）/g, '')}（所有）`;
      store.mutate((_, p) => { p.equipment.artianItems.unshift(copy); });
      dialog.close();
      toast.showSimple(`${copy.name} を複製しました`);
      return;
    }

    if (act === 'delete') {
      const prev = structuredClone(store.state);
      store.mutate((_, p) => {
        p.equipment.artianItems = p.equipment.artianItems.filter((x) => x.id !== draft.id);
      });
      dialog.close();
      toast.showUndo('アーティア個体を削除しました', {
        onUndo: () => store.restoreSnapshot(prev)
      });
    }
  };

  dialog.addEventListener('close', cleanup, { once: true });
  dialog.addEventListener('click', onClick, { signal: ac.signal });
  dialog.addEventListener('change', onChange, { signal: ac.signal });
  dialog.addEventListener('input', onInput, { signal: ac.signal });
  render();
  dialog.showModal();
}
