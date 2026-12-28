/**
 * js/views/equipmentView.js — 5-Category Equipment Collection
 * - Sticky <=88px filter bar (+40px Armor Target-Mode replacement strip)
 * - 96px Armor 2-row 6-chip (342px exact grid, sibling DOM, T1/T2 High Rank only)
 * - 2-row Weapon (+ sharpness track/1-char + melee/gunner spec)
 * - 2-row Charm stepper (+ inline Lv4 🔒)
 * - 100px Decoration (124px right col, 0->1->2->3->0 cycle)
 * - Artian chunk comparison + dynamic import() editor
 */

import { esc, ic, elemIcon, sharpnessBar, fmtSlots } from '../utils/dom.js';
import { isStageUnlocked, getWeaponHuntSummary } from '../calculator.js';
import { openArtianModal } from './artianModal.js?v=2.2.0';
import {
  toggleOwnedItem,
  cycleWishlistItem,
  markEquipmentOwned,
  setWeaponCraftMode
} from '../components/actions.js';

const PARTS = [
  { key: 'head', label: '頭' },
  { key: 'chest', label: '胴' },
  { key: 'arms', label: '腕' },
  { key: 'waist', label: '腰' },
  { key: 'legs', label: '脚' }
];

const BONUS_SHORT = { attack: '攻', affinity: '会', element: '属', sharpness: '斬', ammo: '弾' };
const ARTIAN_ELEM_LABELS = {
  fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍',
  paralysis: '麻痺', blast: '爆破', poison: '毒', sleep: '睡眠', '': '無'
};
const ELEM_FILTERS = [
  ['all', '全属性'],
  ['fire', '火'],
  ['water', '水'],
  ['thunder', '雷'],
  ['ice', '氷'],
  ['dragon', '龍'],
  ['none', '無']
];

export const equipmentView = {
  id: 'equipment',
  label: '装備コレクション',
  icon: 'ic-shield',
  order: 2,

  mount(container, ctx) {
    const { store, data, signal, expanded, params } = ctx;

    const ui = {
      cat: params.get('cat') || 'weapons', // weapons | armors | charms | decorations | artian
      query: params.get('q') || '',
      weaponFilter: 'my', // 'my' | 'all' | weaponType
      elementFilter: 'all', // all | fire | water | thunder | ice | dragon | none
      statusFilter: 'all', // all | target | owned | unowned
      craftableOnly: false, // false = show all stages so ANY equipment can be set as 目標 freely
      rankFilter: 'all', // all | low | high | alpha | beta | gamma
      skillFilter: '',
      materialFilter: params.get('material') || '',
      armorEditMode: 'target', // 'target' | 'owned' — quick toggle
      armorDesignMode: 'type1', // 'type1' | 'type2'
      decoTypeFilter: 'all' // all | weapon | armor
    };

    const STATUS_LABELS = {
      all: 'すべて',
      target: '★ 目標',
      owned: '✓ 所持',
      unowned: '未所持'
    };

    const filterDialog = document.getElementById('filter-dialog');

    const STAGE_TINY = {
      ch1: 'Ch.1', ch2: 'Ch.2', ch3: 'Ch.3', ch4: 'Ch.4', ch5: 'Ch.5', ch6: 'Ch.6',
      hr_end: 'HR後', tu1: 'TU1', tu2: 'TU2', tu3: 'TU3', tu4: 'TU4'
    };
    const getSkillName = (id) => data.meta.skills?.[id]?.name || id;
    const stageShortById = (id) => STAGE_TINY[id] || (data.meta.stages || []).find((s) => s.id === id)?.label?.split(/[\s（(]/)[0] || id;

    const activeFilterCount = () => {
      let n = 0;
      if (ui.statusFilter !== 'all') n++;
      if (ui.rankFilter !== 'all') n++;
      if (ui.skillFilter) n++;
      if (ui.materialFilter) n++;
      if (ui.cat === 'weapons' && ui.elementFilter !== 'all') n++;
      if (ui.cat === 'decorations' && ui.decoTypeFilter !== 'all') n++;
      return n;
    };

    const renderFilterDialog = () => {
      const skills = Object.entries(data.meta.skills || {});
      const stages = data.meta.stages || [];
      const curStage = store.pack.profile.currentStage || 'ch1';
      filterDialog.innerHTML = `
        <div class="mat-panel-head">
          <strong>装備詳細フィルター</strong>
          <button type="button" class="icon-btn" data-f="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
        </div>
        <div class="mat-panel-body">
          <div>
            <label>
              <span class="ticket-label">現在の進行度（「今作れる装備のみ」の基準）</span>
              <select class="field-select" id="f-stage-select">
                ${stages.map((s) => `<option value="${esc(s.id)}" ${s.id === curStage ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div>
            <div class="ticket-label">装備ステータス（未所持 / 目標 / 所持）</div>
            <div class="stage-grid">
              ${[['all', 'すべて'], ['target', '★ 目標'], ['owned', '✓ 所持'], ['unowned', '未所持']].map(([k, l]) =>
                `<button type="button" class="choice-btn" data-f="status" data-val="${k}" aria-pressed="${ui.statusFilter === k}">${l}</button>`
              ).join('')}
            </div>
          </div>
          ${ui.cat === 'armors' ? `
            <div>
              <div class="ticket-label">ランク・α/β/γ 区分</div>
              <div class="stage-grid">
                ${[['all', 'すべて'], ['low', '下位'], ['high', '上位すべて'], ['alpha', 'αシリーズ'], ['beta', 'βシリーズ'], ['gamma', 'γ（歴戦王）']].map(([k, l]) =>
                  `<button type="button" class="choice-btn" data-f="rank" data-val="${k}" aria-pressed="${ui.rankFilter === k}">${l}</button>`
                ).join('')}
              </div>
            </div>
          ` : ''}
          ${ui.cat === 'decorations' ? `
            <div>
              <div class="ticket-label">装飾品区分</div>
              <div class="stage-grid">
                ${[['all', 'すべて'], ['weapon', '武器装飾品 [武]'], ['armor', '防具装飾品 [防]']].map(([k, l]) =>
                  `<button type="button" class="choice-btn" data-f="decoType" data-val="${k}" aria-pressed="${ui.decoTypeFilter === k}">${l}</button>`
                ).join('')}
              </div>
            </div>
          ` : ''}
          <div>
            <label>
              <span class="ticket-label">スキル逆引き（武器・防具・シリーズ・グループ）</span>
              <select class="field-select" id="f-skill-select">
                <option value="">指定なし</option>
                ${skills.map(([id, s]) => `<option value="${id}" ${ui.skillFilter === id ? 'selected' : ''}>${esc(s.name)}（${s.category}）</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;gap:8px;padding-top:6px;">
            <button type="button" class="btn-outline" style="flex:1;" data-f="reset">リセット</button>
            <button type="button" class="btn-primary" style="flex:1;" data-f="close">適用して閉じる</button>
          </div>
        </div>
      `;
    };

    const onFilterClick = (e) => {
      if (e.target === filterDialog) { filterDialog.close(); return; }
      const btn = e.target.closest('button[data-f]');
      if (!btn) return;
      const act = btn.dataset.f;
      if (act === 'close') { filterDialog.close(); render(); return; }
      if (act === 'reset') {
        ui.statusFilter = 'all';
        ui.rankFilter = 'all';
        ui.skillFilter = '';
        ui.materialFilter = '';
        ui.decoTypeFilter = 'all';
        renderFilterDialog();
        render();
        return;
      }
      if (act === 'status') ui.statusFilter = btn.dataset.val;
      if (act === 'rank') ui.rankFilter = btn.dataset.val;
      if (act === 'decoType') ui.decoTypeFilter = btn.dataset.val;
      renderFilterDialog();
      render();
    };
    const onFilterChange = (e) => {
      if (e.target.id === 'f-skill-select') {
        ui.skillFilter = e.target.value;
        render();
      } else if (e.target.id === 'f-stage-select') {
        store.mutate((_, p) => { p.profile.currentStage = e.target.value; });
      }
    };
    filterDialog.addEventListener('click', onFilterClick, { signal });
    filterDialog.addEventListener('change', onFilterChange, { signal });

    const getEqStatus = (id, pack) => {
      if (pack.equipment.ownedIds.includes(id)) return 'owned';
      if (pack.equipment.wishlist[id]) return 'target';
      return 'unowned';
    };

    const matchesStatus = (id, pack) => {
      if (ui.statusFilter === 'all') return true;
      return getEqStatus(id, pack) === ui.statusFilter;
    };

    const renderList = () => {
      const pack = store.pack;
      const curStage = pack.profile.currentStage;
      const q = ui.query.trim().toLowerCase();
      let hiddenByStage = 0;

      // 1. ARMORS
      if (ui.cat === 'armors') {
        const ownedSet = new Set(pack.equipment.ownedIds);
        const trackDesign = true;

        const seriesCounts = new Map();
        for (const a of data.armors) {
          if (!a.seriesSkillId) continue;
          const active = ui.armorEditMode === 'target' ? (!ownedSet.has(a.id) && Boolean(pack.equipment.wishlist[a.id])) : ownedSet.has(a.id);
          if (active) seriesCounts.set(a.seriesSkillId, (seriesCounts.get(a.seriesSkillId) || 0) + 1);
        }

        const filtered = [];
        for (const ser of data.armorSeries) {
          const partArr = Object.values(ser.parts);
          const hasTarget = partArr.some((a) => !ownedSet.has(a.id) && Boolean(pack.equipment.wishlist[a.id]));
          const allOwned = partArr.length > 0 && partArr.every((a) => ownedSet.has(a.id));

          if (ui.rankFilter === 'low' && ser.rank !== 'low') continue;
          if (ui.rankFilter === 'high' && ser.rank !== 'high') continue;
          if (['alpha', 'beta', 'gamma'].includes(ui.rankFilter) && ser.variant !== ui.rankFilter) continue;
          if (ui.skillFilter) {
            const hasSk = ser.seriesSkillId === ui.skillFilter || ser.groupSkillId === ui.skillFilter
              || partArr.some((a) => (a.armorSkills || []).some((s) => s.skillId === ui.skillFilter));
            if (!hasSk) continue;
          }
          if (ui.materialFilter) {
            const hasMat = partArr.some((a) => (a.materials || []).some((m) => m.materialId === ui.materialFilter));
            if (!hasMat) continue;
          }
          if (ui.statusFilter !== 'all' && !partArr.some((a) => matchesStatus(a.id, pack))) continue;
          if (q) {
            const hay = `${ser.seriesName} ${getSkillName(ser.seriesSkillId || '')} ${getSkillName(ser.groupSkillId || '')} ${partArr.map((a) => a.name + ' ' + (a.armorSkills || []).map((s) => getSkillName(s.skillId)).join(' ')).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) continue;
          }

          const unlocked = isStageUnlocked(data, ser.unlockStage, curStage, true);
          if (ui.craftableOnly && !unlocked && !hasTarget) {
            hiddenByStage++;
            continue;
          }
          filtered.push({ ser, unlocked, hasTarget, allOwned });
        }

        if (!filtered.length) return renderEmpty(hiddenByStage);

        // Sort: ★ 目標 first -> 未所持 -> 全所持
        filtered.sort((a, b) => {
          const ra = a.hasTarget ? 0 : (a.allOwned ? 2 : 1);
          const rb = b.hasTarget ? 0 : (b.allOwned ? 2 : 1);
          return ra - rb;
        });

        return `<div class="list-stack">${filtered.map(({ ser, unlocked, hasTarget, allOwned }) => {
          const isOpen = expanded.has(`arm_${ser.seriesId}`);
          const skCount = ser.seriesSkillId ? (seriesCounts.get(ser.seriesSkillId) || 0) : 0;
          const skBadge = ser.seriesSkillId && skCount > 0 ? `<span class="pill tnum">${esc(getSkillName(ser.seriesSkillId).slice(0, 6))} ${skCount}/4</span>` : '';
          const variantLbl = ser.variant === 'alpha' ? 'α' : ser.variant === 'beta' ? 'β' : ser.variant === 'gamma' ? 'γ' : '下位';
          const isHigh = ser.rank !== 'low';
          const showDots = trackDesign && isHigh;
          const allLbl = ui.armorEditMode === 'target' ? '全★' : '全✓';
          const compactCls = !hasTarget && !isOpen ? 'is-compact' : (hasTarget ? 'is-target' : '');

          const chips = PARTS.map((pt) => {
            const arm = ser.parts[pt.key];
            if (!arm) return `<span class="chip-state" style="opacity:.3;">${pt.label}</span>`;
            const isOwned = ownedSet.has(arm.id);
            const isTarget = !isOwned && Boolean(pack.equipment.wishlist[arm.id]);
            const st = isOwned ? 'owned' : (isTarget ? 'now' : 'none');
            const mark = isOwned ? '✓' : (isTarget ? '★' : '');
            const dt = pack.equipment.ownedDesignTypes[arm.id] || (isOwned ? { type1: true, type2: false } : { type1: false, type2: false });

            return `
              <button type="button" class="chip-state armor-part-chip" data-eq="armor-part" data-id="${esc(arm.id)}" data-state="${st}" aria-pressed="${isOwned || isTarget}" aria-label="${esc(arm.name)}">
                <span class="armor-part-top"><span>${pt.label}</span>${mark ? `<span class="st-mark">${mark}</span>` : ''}</span>
                ${showDots ? `<span class="armor-dots"><span class="armor-dot ${dt.type1 ? 'is-on' : ''}"></span><span class="armor-dot ${dt.type2 ? 'is-on' : ''}"></span></span>` : ''}
              </button>
            `;
          }).join('');

          const detailHtml = isOpen ? `
            <div class="detail-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="muted">R${ser.rarity} · ${ser.seriesSkillId ? `シリーズ: ${esc(getSkillName(ser.seriesSkillId))}` : ''} ${ser.groupSkillId ? `/ グループ: ${esc(getSkillName(ser.groupSkillId))}` : ''}</span>
                ${isHigh && Object.values(ser.parts).some((a) => ownedSet.has(a.id)) ? '<span class="pill">重ね着解放済</span>' : ''}
              </div>
              ${ser.seriesSkillId && data.meta.skills[ser.seriesSkillId]?.summary ? `<div class="muted" style="font-size:12px;">${esc(data.meta.skills[ser.seriesSkillId].summary)}</div>` : ''}
              ${PARTS.map((pt) => {
                const arm = ser.parts[pt.key];
                if (!arm) return '';
                const dt = pack.equipment.ownedDesignTypes[arm.id] || (ownedSet.has(arm.id) ? { type1: true, type2: false } : { type1: false, type2: false });
                const matsTxt = (arm.materials || []).map((m) => `${esc(data.byId.materials.get(m.materialId)?.name || m.materialId)}×${m.qty}`).join(', ');
                return `
                  <div style="padding:6px 0;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:4px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong>${esc(arm.name)}</strong>
                      <span class="tnum muted" style="font-size:12px;">防${arm.defense} · ${fmtSlots(arm.slots)}</span>
                    </div>
                    <div style="font-size:12px;">${(arm.armorSkills || []).map((s) => `${esc(getSkillName(s.skillId))}Lv${s.level}`).join(' / ') || 'スキルなし'}</div>
                    <div class="muted" style="font-size:12px;">素材: ${matsTxt}</div>
                    ${showDots ? `
                      <div style="display:flex;gap:6px;margin-top:2px;">
                        <button type="button" class="btn-outline btn-sm" data-eq="armor-dt" data-id="${esc(arm.id)}" data-dt="type1">${dt.type1 ? '✓ ' : ''}タイプ1</button>
                        <button type="button" class="btn-outline btn-sm" data-eq="armor-dt" data-id="${esc(arm.id)}" data-dt="type2">${dt.type2 ? '✓ ' : ''}タイプ2</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          ` : '';

          return `
            <div class="list-row cv-armor ${allOwned ? 'is-row-owned' : ''}" data-expanded="${isOpen}">
              <div class="armor-row ${compactCls}">
                <button type="button" class="armor-row-head" data-eq="toggle-exp" data-key="arm_${esc(ser.seriesId)}" aria-expanded="${isOpen}">
                  <span class="armor-title-wrap">
                    <span class="armor-name">${esc(ser.seriesName)}</span>
                    <span class="pill">${variantLbl}</span>
                    ${skBadge}
                    ${!unlocked ? `<span class="pill">要${esc(stageShortById(ser.unlockStage))}</span>` : ''}
                  </span>
                  <span class="muted" aria-hidden="true">${isOpen ? '▴' : '▾'}</span>
                </button>
                <div class="armor-row-chips">
                  ${chips}
                  <span class="armor-sep" aria-hidden="true"></span>
                  <button type="button" class="armor-all-btn" data-eq="armor-all" data-series="${esc(ser.seriesId)}">${allLbl}</button>
                </div>
              </div>
              ${detailHtml}
            </div>
          `;
        }).join('')}</div>`;
      }

      // 2. WEAPONS
      if (ui.cat === 'weapons') {
        const ownedSet = new Set(pack.equipment.ownedIds);
        const myWpns = new Set(
          Array.isArray(pack.profile.favoriteWeapons)
            ? pack.profile.favoriteWeapons
            : [pack.profile.primaryWeapon, pack.profile.secondaryWeapon].filter(Boolean)
        );
        const filtered = [];

        for (const w of data.weapons) {
          const isOwned = ownedSet.has(w.id);
          const isTarget = !isOwned && Boolean(pack.equipment.wishlist[w.id]);
          if (ui.weaponFilter === 'my' && !myWpns.has(w.weaponType)) continue;
          if (ui.weaponFilter !== 'my' && ui.weaponFilter !== 'all' && w.weaponType !== ui.weaponFilter) continue;
          if (ui.elementFilter === 'none' && w.element?.type) continue;
          if (ui.elementFilter !== 'all' && ui.elementFilter !== 'none' && w.element?.type !== ui.elementFilter) continue;
          if (!matchesStatus(w.id, pack)) continue;
          if (ui.skillFilter && !(w.weaponSkills || []).some((s) => s.skillId === ui.skillFilter)) continue;
          if (ui.materialFilter) {
            const allMats = [...(w.upgradeMaterials || []), ...(w.craftMaterials || [])];
            if (!allMats.some((m) => m.materialId === ui.materialFilter)) continue;
          }
          const craftMode = pack.equipment.wishlist[w.id]?.craftMode || 'upgrade';
          const summary = getWeaponHuntSummary(w, data, ownedSet, craftMode, pack);
          if (q) {
            const monNames = summary.monsters.map((m) => m.name).join(' ');
            const matNames = summary.materials.map((m) => m.name).join(' ');
            const hay = `${w.name} ${(w.weaponSkills || []).map((s) => getSkillName(s.skillId)).join(' ')} ${w.spec?.tag || ''} ${monNames} ${matNames}`.toLowerCase();
            if (!hay.includes(q)) continue;
          }
          const unlocked = isStageUnlocked(data, w.unlockStage, curStage, true);
          if (ui.craftableOnly && !unlocked && !isTarget) { hiddenByStage++; continue; }
          filtered.push({ w, summary, craftMode, unlocked, isOwned, isTarget });
        }

        if (!filtered.length) return renderEmpty(hiddenByStage);

        // Sort: ★ 目標 first -> 未所持 -> ✓ 所持
        filtered.sort((a, b) => {
          const ra = a.isTarget ? 0 : (a.isOwned ? 2 : 1);
          const rb = b.isTarget ? 0 : (b.isOwned ? 2 : 1);
          return ra - rb;
        });

        return `<div class="list-stack">${filtered.map(({ w, summary, craftMode, unlocked, isOwned, isTarget }) => {
          const isOpen = expanded.has(`wpn_${w.id}`);
          const parent = w.parentId ? data.byId.weapons.get(w.parentId) : null;
          const isDirectUpgrade = Boolean(parent && ownedSet.has(parent.id) && !isOwned);
          const showFull = isTarget || isOpen;

          const monHtml = summary.monsters.length
            ? summary.monsters.map((m) => {
                const pTxt = m.parts.length ? `（${esc(m.parts.join('・'))}）` : '';
                return `<button type="button" class="mon-link-pill" data-eq="go-mon" data-mon="${esc(m.id)}">${esc(m.name)}${pTxt}</button>`;
              }).join('')
            : '<span class="pill">採取・鉱石のみ</span>';

          const matTxt = summary.materials.map((m) => `${esc(m.name)}×${m.qty}`).join('・');

          const detail = isOpen ? `
            <div class="detail-panel">
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <span>攻<strong class="tnum">${w.attack}</strong> / 会<strong class="tnum">${w.affinity}%</strong></span>
                <span>スロット: <strong class="tnum">${fmtSlots(w.slots)}</strong></span>
                <span>スキル: <strong>${(w.weaponSkills || []).map((s) => `${esc(getSkillName(s.skillId))}Lv${s.level}`).join(' / ') || 'なし'}</strong></span>
                ${w.spec?.note ? `<span class="muted">${esc(w.spec.note)}</span>` : ''}
              </div>
              ${parent ? `<div class="muted" style="font-size:12px;">派生元: ${esc(parent.name)} ${ownedSet.has(parent.id) ? '(所持済・すぐ強化可)' : '(未所持・派生元素材も合算中)'}</div>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn-outline btn-sm" data-eq="wpn-status" data-id="${esc(w.id)}" data-st="unowned" ${!isOwned && !isTarget ? 'style="border-color:var(--text-primary);"' : ''}>未所持</button>
                <button type="button" class="btn-outline btn-sm" data-eq="wpn-status" data-id="${esc(w.id)}" data-st="target" ${isTarget ? 'style="border:2px solid var(--status-target);"' : ''}>★ 目標</button>
                <button type="button" class="btn-outline btn-sm" data-eq="wpn-status" data-id="${esc(w.id)}" data-st="owned" ${isOwned ? 'style="border-color:var(--status-owned);color:var(--status-owned);"' : ''}>✓ 所持</button>
                ${w.craftMaterials?.length && w.parentId && isTarget ? `
                  <button type="button" class="btn-outline btn-sm" data-eq="wpn-cmode" data-id="${esc(w.id)}" data-mode="${craftMode === 'direct' ? 'upgrade' : 'direct'}">
                    ルート: ${craftMode === 'direct' ? '直接生産' : '派生遡及'}（切替）
                  </button>
                ` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:3px;font-size:12px;">
                <div style="font-weight:700;color:var(--text-muted);">必要素材の内訳${summary.ancestors.length ? '（派生元含む）' : ''}</div>
                ${summary.materials.map((m) => `
                  <div style="display:flex;justify-content:space-between;gap:8px;">
                    <span>${esc(m.name)}${m.part ? ` <span class="muted">(${esc(m.part)})</span>` : ''}${!m.part && m.note ? ` <span class="muted">(${esc(m.note)})</span>` : ''}</span>
                    <strong class="tnum">×${m.qty}</strong>
                  </div>
                `).join('')}
              </div>
              ${summary.topQuests?.length ? `
                <div style="display:flex;flex-direction:column;gap:4px;font-size:12px;padding-top:4px;border-top:1px solid var(--border-hairline);">
                  <div style="font-weight:700;color:var(--text-muted);">この武器のおすすめ狩場</div>
                  ${summary.topQuests.map((g) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                      <span><strong>${esc(g.quest.title)}</strong> <span class="pill">${esc(g.fieldName)}</span></span>
                      <span class="muted tnum">${g.matchedMaterials.map((m) => `${esc(m.name)}`).join('・')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : '';

          // Ultra-compact 1-line layout for non-target weapons so the list stays scannable
          if (!showFull) {
            return `
              <div class="list-row ${isOwned ? 'is-row-owned' : ''}" data-expanded="false">
                <div class="weapon-row is-compact">
                  <button type="button" class="weapon-compact-btn" data-eq="toggle-exp" data-key="wpn_${esc(w.id)}" aria-expanded="false">
                    ${ic(`ic-wpn-${w.weaponType}`, 16, 'ic-glyph')}
                    <span class="weapon-name">${esc(w.name)}</span>
                    <span class="weapon-compact-meta tnum">
                      <span>R${w.rarity}</span>
                      <span>攻${w.attack}</span>
                      ${w.element ? `<span class="weapon-compact-el">${elemIcon(w.element.type, 12)}${w.element.value || ''}</span>` : ''}
                      ${isDirectUpgrade ? '<span class="pill pill-owned">強化可</span>' : ''}
                      ${!unlocked ? `<span class="pill">要${esc(stageShortById(w.unlockStage))}</span>` : ''}
                    </span>
                  </button>
                  <div class="weapon-actions">
                    <button type="button" class="chip-state sq-btn-sm" data-eq="wpn-wl" data-id="${esc(w.id)}" data-state="none" aria-label="目標にする">★</button>
                    <button type="button" class="chip-state sq-btn-sm" data-eq="wpn-own" data-id="${esc(w.id)}" data-state="${isOwned ? 'owned' : 'none'}" aria-label="所持切替">✓</button>
                  </div>
                </div>
              </div>
            `;
          }

          return `
            <div class="list-row ${isTarget ? 'is-row-target' : ''}" data-expanded="${isOpen}">
              <div class="weapon-row ${isTarget ? 'is-target' : ''}">
                <div class="weapon-main-row">
                  <div class="weapon-top">
                    <button type="button" class="weapon-head-btn" data-eq="toggle-exp" data-key="wpn_${esc(w.id)}" aria-expanded="${isOpen}">
                      ${ic(`ic-wpn-${w.weaponType}`, 18, 'ic-glyph')}
                      <span class="weapon-name">${esc(w.name)}</span>
                      <span class="pill tnum">R${w.rarity}</span>
                      ${isDirectUpgrade ? '<span class="pill pill-owned">強化可</span>' : ''}
                      ${!unlocked ? `<span class="pill">要${esc(stageShortById(w.unlockStage))}</span>` : ''}
                      <span class="muted" style="margin-left:auto;">${isOpen ? '▴' : '▾'}</span>
                    </button>
                    <div class="weapon-actions">
                      <button type="button" class="chip-state sq-btn" data-eq="wpn-wl" data-id="${esc(w.id)}" data-state="${isTarget ? 'now' : 'none'}" aria-label="目標切替">★</button>
                      <button type="button" class="chip-state sq-btn" data-eq="wpn-own" data-id="${esc(w.id)}" data-state="${isOwned ? 'owned' : 'none'}" aria-label="所持切替">✓</button>
                    </div>
                  </div>
                  <div class="weapon-bottom tnum">
                    <div class="weapon-stats">
                      <span>攻${w.attack}</span>
                      <span class="muted">会${w.affinity}%</span>
                      ${w.element ? `<span>${elemIcon(w.element.type, 14)}${w.element.value || ''}</span>` : ''}
                    </div>
                    ${sharpnessBar(w.sharpness, w.spec)}
                  </div>
                </div>
                <div class="weapon-hunt-line">
                  <div class="weapon-hunt-monsters">
                    <span class="muted" style="font-weight:700;">倒す相手:</span>
                    ${monHtml}
                  </div>
                  <div class="weapon-hunt-mats tnum">
                    素材: ${matTxt || 'なし'}${summary.ancestors.length ? '（派生分込）' : ''}
                  </div>
                </div>
              </div>
              ${detail}
            </div>
          `;
        }).join('')}</div>`;
      }

      // 3. CHARMS
      if (ui.cat === 'charms') {
        const filtered = [];
        for (const c of data.charms) {
          const cp = pack.equipment.charmProgress[c.id] || { ownedLv: 0, targetLv: 0, priority: 'now' };
          const isTarget = (cp.targetLv || 0) > (cp.ownedLv || 0);
          const isOwned = (cp.ownedLv || 0) > 0 && !isTarget;
          if (ui.statusFilter === 'target' && !isTarget) continue;
          if (ui.statusFilter === 'owned' && (cp.ownedLv || 0) <= 0) continue;
          if (ui.statusFilter === 'unowned' && ((cp.ownedLv || 0) > 0 || isTarget)) continue;
          if (ui.skillFilter && !c.levels.some((l) => l.skills.some((s) => s.skillId === ui.skillFilter))) continue;
          if (ui.materialFilter && !c.levels.some((l) => l.materials.some((m) => m.materialId === ui.materialFilter))) continue;
          if (q && !`${c.name} ${c.levels.map((l) => l.skills.map((s) => getSkillName(s.skillId)).join(' ')).join(' ')}`.toLowerCase().includes(q)) continue;
          const unlocked = isStageUnlocked(data, c.unlockStage, curStage, true);
          if (ui.craftableOnly && !unlocked && !isTarget) { hiddenByStage++; continue; }
          filtered.push({ c, cp, unlocked, isTarget, isOwned });
        }
        if (!filtered.length) return renderEmpty(hiddenByStage);

        filtered.sort((a, b) => {
          const ra = a.isTarget ? 0 : (a.isOwned ? 2 : 1);
          const rb = b.isTarget ? 0 : (b.isOwned ? 2 : 1);
          return ra - rb;
        });

        return `<div class="list-stack">${filtered.map(({ c, cp, unlocked, isTarget, isOwned }) => {
          const isOpen = expanded.has(`ch_${c.id}`);
          const maxLv = c.levels.length;
          const firstSk = c.levels[0]?.skills?.[0];

          const detail = isOpen ? `
            <div class="detail-panel">
              ${c.levels.map((lv) => {
                const lvOk = isStageUnlocked(data, lv.unlockStage || c.unlockStage, curStage, true);
                const mats = lv.materials.map((m) => `${esc(data.byId.materials.get(m.materialId)?.name || m.materialId)}×${m.qty}`).join(', ');
                return `<div style="font-size:12px;"><strong>Lv${lv.level}</strong>${!lvOk ? ` <span class="pill">要${esc(stageShortById(lv.unlockStage || c.unlockStage))}</span>` : ''}: ${lv.skills.map((s) => `${esc(getSkillName(s.skillId))}Lv${s.level}`).join(' / ')} <span class="muted">(${mats})</span></div>`;
              }).join('')}
            </div>
          ` : '';

          return `
            <div class="list-row ${isTarget ? 'is-row-target' : (isOwned ? 'is-row-owned' : '')}" data-expanded="${isOpen}">
              <div class="charm-row ${isTarget ? 'is-target' : 'is-compact'}">
                <button type="button" class="armor-row-head" data-eq="toggle-exp" data-key="ch_${esc(c.id)}" aria-expanded="${isOpen}">
                  <span class="armor-title-wrap">
                    ${ic('ic-charm', 16, 'ic-glyph')}
                    <span class="armor-name">${esc(c.name)}</span>
                    ${firstSk ? `<span class="pill">${esc(getSkillName(firstSk.skillId))}</span>` : ''}
                    ${!unlocked ? `<span class="pill">要${esc(stageShortById(c.unlockStage))}</span>` : ''}
                  </span>
                  <span class="muted">${isOpen ? '▴' : '▾'}</span>
                </button>
                <div class="charm-steppers tnum">
                  <div class="stepper-box ${cp.ownedLv > 0 ? 'is-owned' : ''}">
                    <button type="button" class="stepper-btn" data-eq="charm-lv" data-id="${esc(c.id)}" data-field="ownedLv" data-delta="-1" aria-label="所持Lv減少">−</button>
                    <span class="stepper-val">所持 Lv${cp.ownedLv || 0}</span>
                    <button type="button" class="stepper-btn" data-eq="charm-lv" data-id="${esc(c.id)}" data-field="ownedLv" data-delta="1" data-max="${maxLv}" aria-label="所持Lv増加">＋</button>
                  </div>
                  <div class="stepper-box ${isTarget ? 'is-target' : ''}">
                    <button type="button" class="stepper-btn" data-eq="charm-lv" data-id="${esc(c.id)}" data-field="targetLv" data-delta="-1" aria-label="目標Lv減少">−</button>
                    <span class="stepper-val">目標 Lv${cp.targetLv || 0}</span>
                    <button type="button" class="stepper-btn" data-eq="charm-lv" data-id="${esc(c.id)}" data-field="targetLv" data-delta="1" data-max="${maxLv}" aria-label="目標Lv増加">＋</button>
                  </div>
                </div>
              </div>
              ${detail}
            </div>
          `;
        }).join('')}</div>`;
      }

      // 4. DECORATIONS
      if (ui.cat === 'decorations') {
        const filtered = [];
        for (const d of data.decorations) {
          const st = pack.equipment.decorations[d.id] || { owned: 0, target: 0 };
          const isTarget = st.target > st.owned;
          if (ui.decoTypeFilter !== 'all' && d.decoType !== ui.decoTypeFilter) continue;
          if (ui.statusFilter === 'target' && !isTarget) continue;
          if (ui.statusFilter === 'owned' && st.owned <= 0) continue;
          if (ui.statusFilter === 'unowned' && (st.owned > 0 || isTarget)) continue;
          if (ui.skillFilter && !d.skills.some((s) => s.skillId === ui.skillFilter)) continue;
          if (q && !`${d.name} ${d.skills.map((s) => getSkillName(s.skillId)).join(' ')} ${d.sourceLabel}`.toLowerCase().includes(q)) continue;
          const unlocked = isStageUnlocked(data, d.unlockStage, curStage, true);
          if (ui.craftableOnly && !unlocked && !isTarget) { hiddenByStage++; continue; }
          filtered.push({ d, st, isTarget });
        }
        if (!filtered.length) return renderEmpty(hiddenByStage);

        filtered.sort((a, b) => (b.isTarget ? 1 : 0) - (a.isTarget ? 1 : 0));

        return `<div class="list-stack">${filtered.map(({ d, st }) => {
          const isOpen = expanded.has(`dc_${d.id}`);
          const done = st.target > 0 && st.owned >= st.target;
          const detail = isOpen ? `
            <div class="detail-panel">
              <div class="muted" style="font-size:12px;">入手元: ${esc(d.sourceLabel)}</div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:12px;">目標数（無制限調整）:</span>
                <button type="button" class="stepper-btn" data-eq="deco-target-step" data-id="${esc(d.id)}" data-delta="-1">−</button>
                <strong class="tnum">${st.target}</strong>
                <button type="button" class="stepper-btn" data-eq="deco-target-step" data-id="${esc(d.id)}" data-delta="1">＋</button>
              </div>
            </div>
          ` : '';

          return `
            <div class="list-row cv-deco" data-expanded="${isOpen}">
              <div class="deco-row">
                <button type="button" class="deco-left" data-eq="toggle-exp" data-key="dc_${esc(d.id)}" aria-expanded="${isOpen}">
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                    ${ic(d.decoType === 'weapon' ? 'ic-deco-weapon' : 'ic-deco-armor', 15, 'ic-glyph')}
                    <span class="pill">${d.decoType === 'weapon' ? '武' : '防'}</span>
                    <strong>${esc(d.name)}</strong>
                  </div>
                  <div style="font-size:12px;">${d.skills.map((s) => `${esc(getSkillName(s.skillId))}Lv${s.level}`).join(' / ')}</div>
                  <div class="muted" style="font-size:11px;">${esc(d.sourceLabel)}</div>
                </button>
                <div class="deco-right tnum">
                  <button type="button" class="deco-target-btn" data-eq="deco-cycle" data-id="${esc(d.id)}" data-active="${st.target > 0 && !done}" data-done="${done}">
                    ${done ? `✓ 目標 ${st.target}` : (st.target > 0 ? `★ 目標 ${st.target}` : '目標 0')}
                  </button>
                  <div class="deco-qty-row">
                    <button type="button" class="stepper-btn" data-eq="deco-own" data-id="${esc(d.id)}" data-delta="-1" aria-label="所持数減">−</button>
                    <span class="deco-qty-num">${st.owned}</span>
                    <button type="button" class="stepper-btn" data-eq="deco-own" data-id="${esc(d.id)}" data-delta="1" aria-label="所持数増">＋</button>
                  </div>
                </div>
              </div>
              ${detail}
            </div>
          `;
        }).join('')}</div>`;
      }

      // 5. ARTIAN / GOG ARTIAN
      const allArtian = pack.equipment.artianItems || [];
      if (!allArtian.length) {
        return `
          <div class="empty-state">
            ${ic('ic-artian', 32, 'ic-glyph')}
            <p>アーティア／巨戟アーティアの「目標（理想個体）」と「所持個体」を定番プリセット＆1タップで記録・比較できます。</p>
            <button type="button" class="btn-primary" data-eq="artian-new">＋ アーティア個体を追加</button>
          </div>
        `;
      }

      const targets = allArtian.filter((a) => a.status === 'target');
      const ownedArtianCount = allArtian.filter((a) => a.status === 'owned').length;
      const items = allArtian.filter((a) => {
        if (ui.statusFilter === 'target' && a.status !== 'target') return false;
        if (ui.statusFilter === 'owned' && a.status !== 'owned') return false;
        if (ui.statusFilter === 'unowned' && a.status === 'owned') return false;
        if (q) {
          const wName = data.meta.weaponTypes.find((w) => w.id === a.weaponType)?.name || '';
          const eLbl = ARTIAN_ELEM_LABELS[a.element || ''] || a.element || '';
          const hay = `${a.name} ${wName} ${eLbl} ${a.tier} ${getSkillName(a.seriesSkillId || '')} ${getSkillName(a.groupSkillId || '')} ${a.memo || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const artBar = `
        <div class="quick-row" style="justify-content:space-between;flex-wrap:wrap;">
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-eq="quick-status" data-val="all" aria-pressed="${ui.statusFilter === 'all'}">すべて (${allArtian.length})</button>
            <button type="button" class="quick-chip" data-eq="quick-status" data-val="target" aria-pressed="${ui.statusFilter === 'target'}">★ 目標 (${targets.length})</button>
            <button type="button" class="quick-chip" data-eq="quick-status" data-val="owned" aria-pressed="${ui.statusFilter === 'owned'}">✓ 所持 (${ownedArtianCount})</button>
          </div>
          <button type="button" class="btn-primary btn-sm" data-eq="artian-new">＋ 個体を追加</button>
        </div>
      `;

      if (!items.length) {
        return `${artBar}<div class="empty-state"><p>条件に一致するアーティア個体がありません。</p></div>`;
      }

      return `
        ${artBar}
        <div class="list-stack">
          ${items.map((a) => {
            const ref = a.status === 'owned' ? targets.find((t) => t.weaponType === a.weaponType && t.element === a.element) : null;
            const summary = Object.entries((a.bonuses || []).reduce((acc, b) => { acc[b] = (acc[b] || 0) + 1; return acc; }, {}))
              .map(([k, v]) => `${BONUS_SHORT[k] || k}×${v}`).join(' ');
            const isBasicElem = ['fire', 'water', 'thunder', 'ice', 'dragon'].includes(a.element);
            const elemBadge = isBasicElem
              ? elemIcon(a.element, 14)
              : `<span class="pill">${esc(ARTIAN_ELEM_LABELS[a.element || ''] || a.element || '無')}</span>`;
            return `
              <div class="list-row">
                <div class="artian-row">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <div style="display:flex;align-items:center;gap:6px;min-width:0;flex:1;flex-wrap:wrap;">
                      ${ic(`ic-wpn-${a.weaponType}`, 18, 'ic-glyph')}
                      ${elemBadge}
                      <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(a.name)}</strong>
                      <span class="pill">${a.tier === 'gog' ? '巨戟' : a.tier.toUpperCase()}</span>
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      <button type="button" class="chip-state" style="min-height:32px;padding:0 8px;font-size:11px;white-space:nowrap;" data-eq="artian-toggle-status" data-id="${esc(a.id)}" data-state="${a.status === 'owned' ? 'owned' : 'now'}">
                        ${a.status === 'owned' ? '✓ 所持' : '★ 目標'}
                      </button>
                      <button type="button" class="btn-outline btn-sm" style="min-height:32px;" data-eq="artian-edit" data-id="${esc(a.id)}">編集</button>
                    </div>
                  </div>
                  <div class="artian-chunks tnum">
                    <span class="muted" style="font-size:11px;">生産</span>
                    ${(a.parts || []).map((p, i) => {
                      const diff = ref && ref.parts?.[i] && ref.parts[i] !== p;
                      return `<span class="artian-slot ${diff ? 'is-diff' : ''}">${BONUS_SHORT[p] || p}</span>`;
                    }).join('')}
                    <span class="muted">｜</span>
                    <span class="muted" style="font-size:11px;">復元</span>
                    ${(a.bonuses || []).map((b, i) => {
                      const diff = ref && ref.bonuses?.[i] && ref.bonuses[i] !== b;
                      return `<span class="artian-slot ${diff ? 'is-diff' : ''}">${BONUS_SHORT[b] || b}</span>`;
                    }).join('')}
                    ${summary ? `<span class="muted" style="font-size:12px;">(${summary})</span>` : ''}
                  </div>
                  ${(a.seriesSkillId || a.groupSkillId || a.memo) ? `
                    <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:12px;">
                      ${a.seriesSkillId ? `<span class="pill">${esc(getSkillName(a.seriesSkillId))}</span>` : ''}
                      ${a.groupSkillId ? `<span class="pill">${esc(getSkillName(a.groupSkillId))}</span>` : ''}
                      ${a.memo ? `<span class="muted">${esc(a.memo)}</span>` : ''}
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    };

    const renderEmpty = (hiddenByStage) => `
      <div class="empty-state">
        <p>条件に一致する装備がありません。</p>
        ${hiddenByStage > 0 ? `<p class="tnum" style="color:var(--text-primary);font-weight:600;">現在作れる装備のみ表示中のため ${hiddenByStage} 件が非表示です。</p>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
          <button type="button" class="btn-primary" data-eq="reset-filters">フィルタをリセット</button>
          ${hiddenByStage > 0 ? '<button type="button" class="btn-outline" data-eq="show-all-stages">全ステージ表示にする</button>' : ''}
        </div>
      </div>
    `;

    const render = () => {
      const fCount = activeFilterCount();
      const showT1T2 = ui.cat === 'armors' && ui.armorEditMode === 'owned';

      const pills = [];
      if (ui.statusFilter !== 'all') pills.push({ key: 'status', label: `状態: ${STATUS_LABELS[ui.statusFilter] || ui.statusFilter}` });
      if (ui.rankFilter !== 'all') pills.push({ key: 'rank', label: `区分: ${ui.rankFilter}` });
      if (ui.skillFilter) pills.push({ key: 'skill', label: `スキル: ${getSkillName(ui.skillFilter)}` });
      if (ui.materialFilter) pills.push({ key: 'material', label: `素材: ${data.byId.materials.get(ui.materialFilter)?.name || ui.materialFilter}` });
      if (ui.cat === 'weapons' && ui.elementFilter !== 'all') {
        const elLbl = ELEM_FILTERS.find(([k]) => k === ui.elementFilter)?.[1] || ui.elementFilter;
        pills.push({ key: 'element', label: `属性: ${elLbl}` });
      }
      if (ui.cat === 'decorations' && ui.decoTypeFilter !== 'all') pills.push({ key: 'decoType', label: ui.decoTypeFilter === 'weapon' ? '武器珠' : '防具珠' });

      const curStage = store.pack.profile.currentStage || 'ch1';
      const stageShort = stageShortById(curStage);
      const stages = data.meta.stages || [];

      const pack = store.pack;
      const ownedSet = new Set(pack.equipment.ownedIds);
      const targetWpnCount = data.weapons.filter((w) => !ownedSet.has(w.id) && Boolean(pack.equipment.wishlist[w.id])).length;

      const statusQuickBar = ui.cat !== 'artian' ? `
        <div class="quick-scroll">
          ${[
            ['all', 'すべて'],
            ['target', ui.cat === 'weapons' && targetWpnCount ? `★ 目標 (${targetWpnCount})` : '★ 目標'],
            ['unowned', '未所持'],
            ['owned', '✓ 所持']
          ].map(([k, lbl]) => `
            <button type="button" class="quick-chip" data-eq="quick-status" data-val="${k}" aria-pressed="${ui.statusFilter === k}">${lbl}</button>
          `).join('')}
          <button type="button" class="quick-chip" data-eq="toggle-craftable" aria-pressed="${ui.craftableOnly}">
            ${ui.craftableOnly ? `✓ ${esc(stageShort)}で作れる装備のみ` : `今作れる装備のみ (${esc(stageShort)})`}
          </button>
          <select class="quick-stage-select" id="eq-stage-select" aria-label="進行度ステージ切替">
            ${stages.map((s) => `<option value="${esc(s.id)}" ${s.id === curStage ? 'selected' : ''}>進行:${esc(stageShortById(s.id))}</option>`).join('')}
          </select>
        </div>
      ` : '';

      const quickRowHtml = ui.cat === 'weapons' ? `
        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          ${statusQuickBar}
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-eq="wpn-type" data-val="my" aria-pressed="${ui.weaponFilter === 'my'}">★ マイ武器</button>
            <button type="button" class="quick-chip" data-eq="wpn-type" data-val="all" aria-pressed="${ui.weaponFilter === 'all'}">全14種</button>
            ${data.meta.weaponTypes.map((w) => `
              <button type="button" class="quick-chip" data-eq="wpn-type" data-val="${w.id}" aria-pressed="${ui.weaponFilter === w.id}">
                ${ic(`ic-wpn-${w.id}`, 14, 'ic-glyph')} ${esc(w.short)}
              </button>
            `).join('')}
          </div>
          <div class="quick-scroll">
            ${ELEM_FILTERS.map(([k, lbl]) => `
              <button type="button" class="quick-chip" data-eq="wpn-elem" data-val="${k}" aria-pressed="${ui.elementFilter === k}">
                ${k !== 'all' && k !== 'none' ? elemIcon(k, 13) : ''}${lbl}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ui.cat === 'armors' ? `
        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          ${statusQuickBar}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div class="seg-group" role="group" aria-label="防具編集モード">
              <button type="button" class="seg-btn" data-eq="armor-mode" data-val="target" aria-pressed="${ui.armorEditMode === 'target'}">★ 目標</button>
              <button type="button" class="seg-btn" data-eq="armor-mode" data-val="owned" aria-pressed="${ui.armorEditMode === 'owned'}">✓ 所持</button>
            </div>
            ${showT1T2 ? `
              <div class="seg-group" role="group" aria-label="重ね着デザイン">
                <button type="button" class="seg-btn" data-eq="armor-dt-mode" data-val="type1" aria-pressed="${ui.armorDesignMode === 'type1'}">T1</button>
                <button type="button" class="seg-btn" data-eq="armor-dt-mode" data-val="type2" aria-pressed="${ui.armorDesignMode === 'type2'}">T2</button>
              </div>
            ` : `<span class="muted" style="font-size:12px;">${ui.armorEditMode === 'owned' ? 'タップで所持切替' : 'タップで目標ON/OFF'}</span>`}
          </div>
        </div>
      ` : statusQuickBar ? `
        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          ${statusQuickBar}
        </div>
      ` : '';

      const ownedTotal = store.pack.equipment.ownedIds.length;
      const targetTotal = Object.keys(store.pack.equipment.wishlist || {}).length;

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">装備コレクション</h1>
          <div class="page-head-actions">
            <span class="pill tnum">所持 ${ownedTotal} · ★目標 ${targetTotal}</span>
          </div>
        </div>
        <div class="eq-sticky">
          <div class="cat-tabs" role="tablist">
            ${[['weapons', '武器'], ['armors', '防具'], ['charms', '護石'], ['decorations', '装飾'], ['artian', 'アーティア']].map(([k, l]) =>
              `<button type="button" class="cat-tab" role="tab" data-eq="cat" data-val="${k}" aria-selected="${ui.cat === k}">${l}</button>`
            ).join('')}
          </div>
          <div class="search-row">
            <div class="search-box">
              ${ic('ic-search', 16)}
              <input type="search" class="search-input" id="eq-search-input" placeholder="武器名・モンスター・素材・スキルで検索..." value="${esc(ui.query)}">
            </div>
            <button type="button" class="filter-trigger" data-eq="open-filter">
              ${ic('ic-sliders', 16)} 絞込${fCount ? ` (${fCount})` : ''}
            </button>
          </div>
        </div>
        ${pills.length ? `
          <div class="active-pills">
            ${pills.map((p) => `<button type="button" class="filter-chip-rm" data-eq="rm-pill" data-key="${p.key}">× ${esc(p.label)}</button>`).join('')}
          </div>
        ` : ''}
        ${quickRowHtml}
        <div id="eq-list-root">${renderList()}</div>
      `;
    };

    render();
    store.subscribe(() => {
      if (document.activeElement?.id === 'eq-search-input') {
        const root = container.querySelector('#eq-list-root');
        if (root) { root.innerHTML = renderList(); return; }
      }
      render();
    }, signal);

    container.addEventListener('input', (e) => {
      if (e.target.id === 'eq-search-input') {
        ui.query = e.target.value;
        const root = container.querySelector('#eq-list-root');
        if (root) root.innerHTML = renderList();
      }
    }, { signal });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'eq-stage-select') {
        const nextStage = e.target.value;
        store.mutate((_, p) => { p.profile.currentStage = nextStage; });
        ctx.toast.showSimple(`進行度を ${stageShortById(nextStage)} に更新しました`);
      }
    }, { signal });

    container.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-eq]');
      if (!btn) return;
      const act = btn.dataset.eq;

      if (act === 'cat') { ui.cat = btn.dataset.val; render(); return; }
      if (act === 'open-filter') { renderFilterDialog(); filterDialog.showModal(); return; }
      if (act === 'quick-status') { ui.statusFilter = btn.dataset.val; render(); return; }
      if (act === 'toggle-craftable') { ui.craftableOnly = !ui.craftableOnly; render(); return; }
      if (act === 'show-all-stages') { ui.craftableOnly = false; render(); return; }
      if (act === 'wpn-type') { ui.weaponFilter = btn.dataset.val; render(); return; }
      if (act === 'wpn-elem') { ui.elementFilter = btn.dataset.val; render(); return; }
      if (act === 'go-mon') { ctx.router.navigate('monsters', { param: btn.dataset.mon }); return; }
      if (act === 'armor-mode') { ui.armorEditMode = btn.dataset.val; render(); return; }
      if (act === 'armor-dt-mode') { ui.armorDesignMode = btn.dataset.val; render(); return; }
      if (act === 'rm-pill') {
        const k = btn.dataset.key;
        if (k === 'status') ui.statusFilter = 'all';
        if (k === 'rank') ui.rankFilter = 'all';
        if (k === 'skill') ui.skillFilter = '';
        if (k === 'material') ui.materialFilter = '';
        if (k === 'element') ui.elementFilter = 'all';
        if (k === 'decoType') ui.decoTypeFilter = 'all';
        render();
        return;
      }
      if (act === 'reset-filters') {
        ui.query = '';
        ui.statusFilter = 'all';
        ui.craftableOnly = false;
        ui.rankFilter = 'all';
        ui.skillFilter = '';
        ui.materialFilter = '';
        ui.elementFilter = 'all';
        ui.decoTypeFilter = 'all';
        if (ui.cat === 'weapons') ui.weaponFilter = 'all';
        render();
        return;
      }
      if (act === 'toggle-exp') {
        const key = btn.dataset.key;
        if (expanded.has(key)) expanded.delete(key);
        else expanded.add(key);
        const root = container.querySelector('#eq-list-root');
        if (root) root.innerHTML = renderList();
        return;
      }
      if (act === 'armor-part') {
        const id = btn.dataset.id;
        if (ui.armorEditMode === 'target') {
          cycleWishlistItem(ctx, id, { mode: 'toggleTarget' });
        } else {
          toggleOwnedItem(ctx, id, { designType: ui.armorDesignMode });
        }
        return;
      }
      if (act === 'armor-dt') {
        toggleOwnedItem(ctx, btn.dataset.id, { designType: btn.dataset.dt });
        return;
      }
      if (act === 'armor-all') {
        const ser = data.armorSeries.find((s) => s.seriesId === btn.dataset.series);
        if (!ser) return;
        const partIds = Object.values(ser.parts).map((a) => a.id);
        const prevState = structuredClone(store.state);
        if (ui.armorEditMode === 'target') {
          const allTarget = partIds.every((id) => Boolean(store.pack.equipment.wishlist[id]));
          store.mutate((_, p) => {
            for (const id of partIds) {
              if (allTarget) delete p.equipment.wishlist[id];
              else if (!p.equipment.ownedIds.includes(id)) p.equipment.wishlist[id] = { priority: 'now' };
            }
          });
          ctx.toast.showUndo(`${ser.seriesName} を一括${allTarget ? '目標解除' : '目標登録'}`, {
            onUndo: () => store.restoreSnapshot(prevState)
          });
        } else {
          const ownedSet = new Set(store.pack.equipment.ownedIds);
          const allOwned = partIds.every((id) => ownedSet.has(id));
          store.mutate((_, p) => {
            const set = new Set(p.equipment.ownedIds);
            for (const id of partIds) {
              if (allOwned) { set.delete(id); delete p.equipment.ownedDesignTypes[id]; }
              else { set.add(id); delete p.equipment.wishlist[id]; }
            }
            p.equipment.ownedIds = [...set];
          });
          ctx.toast.showUndo(`${ser.seriesName} を一括${allOwned ? '所持解除' : '所持済'}`, {
            onUndo: () => store.restoreSnapshot(prevState)
          });
        }
        return;
      }
      if (act === 'wpn-own') { toggleOwnedItem(ctx, btn.dataset.id); return; }
      if (act === 'wpn-wl') { cycleWishlistItem(ctx, btn.dataset.id, { mode: 'toggleTarget' }); return; }
      if (act === 'wpn-status') {
        const id = btn.dataset.id;
        const st = btn.dataset.st;
        if (st === 'owned') {
          if (!store.pack.equipment.ownedIds.includes(id)) markEquipmentOwned(ctx, id, { kind: 'weapon' });
        } else if (st === 'target') {
          cycleWishlistItem(ctx, id, { mode: 'setTarget' });
        } else {
          store.mutate((_, p) => {
            p.equipment.ownedIds = p.equipment.ownedIds.filter((x) => x !== id);
            delete p.equipment.wishlist[id];
          });
        }
        return;
      }
      if (act === 'wpn-cmode') { setWeaponCraftMode(ctx, btn.dataset.id, btn.dataset.mode); return; }
      if (act === 'charm-lv') {
        const id = btn.dataset.id;
        const field = btn.dataset.field;
        const delta = Number(btn.dataset.delta);
        const charm = data.byId.charms.get(id);
        const maxLv = charm?.levels?.length || 1;
        const cp = store.pack.equipment.charmProgress[id] || { ownedLv: 0, targetLv: 0, priority: 'now' };
        const nextVal = Math.max(0, Math.min(maxLv, (cp[field] || 0) + delta));
        if (field === 'ownedLv' && nextVal > (cp.ownedLv || 0) && (cp.targetLv || 0) >= nextVal) {
          markEquipmentOwned(ctx, id, { kind: 'charm', targetLv: nextVal });
        } else {
          store.mutate((_, p) => {
            p.equipment.charmProgress[id] = { ...cp, priority: 'now', [field]: nextVal };
          });
        }
        return;
      }
      if (act === 'deco-cycle') {
        const id = btn.dataset.id;
        store.mutate((_, p) => {
          const st = p.equipment.decorations[id] || { owned: 0, target: 0 };
          const next = st.target >= 3 ? 0 : st.target + 1;
          p.equipment.decorations[id] = { ...st, target: next };
        });
        return;
      }
      if (act === 'deco-own' || act === 'deco-target-step') {
        const id = btn.dataset.id;
        const delta = Number(btn.dataset.delta);
        const key = act === 'deco-own' ? 'owned' : 'target';
        store.mutate((_, p) => {
          const st = p.equipment.decorations[id] || { owned: 0, target: 0 };
          p.equipment.decorations[id] = { ...st, [key]: Math.max(0, (st[key] || 0) + delta) };
        });
        return;
      }
      if (act === 'artian-toggle-status') {
        const id = btn.dataset.id;
        const prev = structuredClone(store.state);
        let nextLabel = '';
        store.mutate((_, p) => {
          const item = (p.equipment.artianItems || []).find((x) => x.id === id);
          if (!item) return;
          item.status = item.status === 'owned' ? 'target' : 'owned';
          nextLabel = `${item.name} を${item.status === 'owned' ? '✓ 所持' : '★ 目標'}に変更しました`;
        });
        if (nextLabel) {
          ctx.toast.showUndo(nextLabel, { onUndo: () => store.restoreSnapshot(prev) });
        }
        return;
      }
      if (act === 'artian-new' || act === 'artian-edit') {
        openArtianModal(ctx, act === 'artian-edit' ? btn.dataset.id : null);
      }
    }, { signal });
  }
};
