/**
 * js/views/artianModal.js — Dynamically imported Artian / Gogmazios Artian
 * 5-tap keyboard-free chip builder + 1-tap Duplicate Target -> Owned + Safe Delete.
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
  { id: '', label: '無/状態' }
];

export function openArtianModal(ctx, editId = null) {
  const { store, data, toast } = ctx;
  const dialog = document.getElementById('artian-dialog');
  const existing = editId ? (store.pack.equipment.artianItems || []).find((a) => a.id === editId) : null;

  let draft = existing ? structuredClone(existing) : {
    id: `art_${Date.now().toString(36)}`,
    name: '',
    weaponType: store.pack.profile.primaryWeapon || 'great_sword',
    tier: 'gog',
    status: 'target',
    element: 'dragon',
    parts: ['attack', 'attack', 'attack'],
    bonuses: ['attack', 'attack', 'attack', 'sharpness', 'sharpness'],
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
            <span class="ticket-label">武器種</span>
            <select class="field-select" id="am-wpn">
              ${data.meta.weaponTypes.map((w) => `<option value="${w.id}" ${w.id === draft.weaponType ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
            </select>
          </label>
          <label>
            <span class="ticket-label">ティア区分</span>
            <select class="field-select" id="am-tier">
              <option value="gog" ${draft.tier === 'gog' ? 'selected' : ''}>巨戟アーティア（TU4）</option>
              <option value="r8" ${draft.tier === 'r8' ? 'selected' : ''}>R8 アーティア</option>
              <option value="r7" ${draft.tier === 'r7' ? 'selected' : ''}>R7 アーティア</option>
              <option value="r6" ${draft.tier === 'r6' ? 'selected' : ''}>R6 アーティア</option>
            </select>
          </label>
        </div>

        <div>
          <div class="ticket-label">属性</div>
          <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;">
            ${ELEMS.map((el) => `<button type="button" class="choice-btn" style="padding:0;" data-am="elem" data-val="${el.id}" aria-pressed="${draft.element === el.id}">${el.label}</button>`).join('')}
          </div>
        </div>

        <div>
          <div class="ticket-label tnum">生産パーツ（${draft.parts.length}/3）— タップで追加／枠タップで削除</div>
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            ${[0, 1, 2].map((i) => draft.parts[i]
              ? `<button type="button" class="chip-state" style="flex:1;" data-am="rm-part" data-idx="${i}" data-state="owned">${esc(shortMap[draft.parts[i]] || draft.parts[i])} ×</button>`
              : `<span class="chip-state" style="flex:1;opacity:.4;">枠${i + 1}</span>`
            ).join('')}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            ${PART_OPTS.map((p) => `<button type="button" class="btn-outline" data-am="add-part" data-val="${p.id}">＋ ${p.label}</button>`).join('')}
          </div>
        </div>

        <div>
          <div class="ticket-label tnum">復元ボーナス（${draft.bonuses.length}/5）— タップで追加／枠タップで削除</div>
          <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-bottom:6px;">
            ${[0, 1, 2, 3, 4].map((i) => draft.bonuses[i]
              ? `<button type="button" class="chip-state" data-am="rm-bonus" data-idx="${i}" data-state="now">${esc(shortMap[draft.bonuses[i]] || draft.bonuses[i])}</button>`
              : `<span class="chip-state" style="opacity:.4;">${i + 1}</span>`
            ).join('')}
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;">
            ${BONUS_OPTS.map((b) => `<button type="button" class="btn-outline btn-sm" style="min-height:44px;" data-am="add-bonus" data-val="${b.id}">＋ ${b.label}</button>`).join('')}
          </div>
        </div>

        ${draft.tier === 'gog' ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>
              <span class="ticket-label">巨戟シリーズスキル</span>
              <select class="field-select" id="am-series">
                <option value="">なし</option>
                ${seriesSkills.map(([id, s]) => `<option value="${id}" ${id === draft.seriesSkillId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </label>
            <label>
              <span class="ticket-label">巨戟グループスキル</span>
              <select class="field-select" id="am-group">
                <option value="">なし</option>
                ${groupSkills.map(([id, s]) => `<option value="${id}" ${id === draft.groupSkillId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </label>
          </div>
        ` : ''}

        <label>
          <span class="ticket-label">個体名（空欄なら自動命名）</span>
          <input type="text" class="field-input" id="am-name" value="${esc(draft.name)}" placeholder="例: 龍大剣（巨戟理論値）">
        </label>
        <label>
          <span class="ticket-label">メモ（任意）</span>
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

  const cleanup = () => {
    dialog.removeEventListener('click', onClick);
    dialog.removeEventListener('change', onChange);
    dialog.removeEventListener('input', onInput);
  };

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
    if (e.target === dialog) { dialog.close(); cleanup(); return; }
    const btn = e.target.closest('button[data-am]');
    if (!btn) return;
    const act = btn.dataset.am;

    if (act === 'close') { dialog.close(); cleanup(); return; }
    if (act === 'status') { draft.status = btn.dataset.val; render(); return; }
    if (act === 'elem') { draft.element = btn.dataset.val; render(); return; }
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
      cleanup();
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
      cleanup();
      toast.showSimple(`${copy.name} を複製しました`);
      return;
    }

    if (act === 'delete') {
      const prev = structuredClone(store.state);
      store.mutate((_, p) => {
        p.equipment.artianItems = p.equipment.artianItems.filter((x) => x.id !== draft.id);
      });
      dialog.close();
      cleanup();
      toast.showUndo('アーティア個体を削除しました', {
        onUndo: () => store.restoreSnapshot(prev)
      });
    }
  };

  dialog.addEventListener('click', onClick);
  dialog.addEventListener('change', onChange);
  dialog.addEventListener('input', onInput);
  render();
  dialog.showModal();
}
