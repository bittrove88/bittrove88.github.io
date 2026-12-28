/**
 * js/views/monsterView.js — Species-Grouped & Strength-Sorted Monster Encyclopedia (#monsters)
 * - Zero spoiler hiding: all 34 large monsters are visible with linked quest counts, weaknesses & needed materials
 * - Grouped by Species Category (or flat ascending Strength order), with Species & Field filters
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import { aggregateRequirements, getMonsterNeededInfo, getQuestsForMonster } from '../calculator.js';
import { mountMonsterDetail } from './monsterDetail.js?v=2.2.0';

const SPECIES_ORDER = [
  '両生種',
  '鳥竜種',
  '獣竜種',
  '鋏角種',
  '牙獣種',
  '海竜種',
  '頭足種',
  '飛竜種',
  '造竜種',
  '？？？',
  '古龍種'
];

export const monsterView = {
  id: 'monsters',
  label: 'モンスター図鑑',
  icon: 'ic-book-open',
  order: 5,

  mount(container, ctx) {
    if (ctx.param) {
      return mountMonsterDetail(container, ctx, decodeURIComponent(ctx.param));
    }

    const { store, data, signal, router } = ctx;
    let query = '';
    let fieldFilter = 'all';
    let speciesFilter = 'all';
    let viewMode = 'category'; // 'category' | 'strength'

    const sortByPower = (arr) => [...arr].sort((a, b) => (Number(a.powerRank) || 99) - (Number(b.powerRank) || 99));

    const getOrderedSpecies = () => {
      const counts = new Map();
      for (const m of data.monsters || []) {
        const sp = m.species || 'その他';
        counts.set(sp, (counts.get(sp) || 0) + 1);
      }
      const list = [...counts.keys()].sort((a, b) => {
        const ia = SPECIES_ORDER.indexOf(a);
        const ib = SPECIES_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
      return { list, counts };
    };

    const renderCard = (mon, pack, reqs, mainDmg) => {
      const needed = getMonsterNeededInfo(mon.id, data, reqs);
      const questCount = getQuestsForMonster(mon.id, data).length;
      const topWeak = Object.entries(mon.weaknesses || {})
        .filter(([, v]) => v >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2);
      const note = pack.monsterNotes[mon.id] || {};
      const hz = mon.bestHitzones || {};

      return `
        <article class="monster-card">
          ${needed.parts.length ? `<div class="part-break-strip">${ic('ic-target', 14)} 要: ${esc(needed.parts.join(' / '))}</div>` : ''}
          <button type="button" class="monster-card-btn" data-mon-open="${esc(mon.id)}">
            <div class="specimen-plate">
              ${ic(mon.speciesIcon || 'ic-sp-flying', 32, 'ic-glyph')}
              ${mon.image ? `<img src="${esc(mon.image)}" width="56" height="56" loading="lazy" decoding="async" alt="" onerror="this.hidden=true">` : ''}
            </div>
            <div class="monster-info">
              <div class="monster-name-row">
                <span class="monster-name">${esc(mon.name)}</span>
                <span style="display:inline-flex;gap:4px;align-items:center;flex-shrink:0;">
                  ${note.smallCrown || note.largeCrown ? `<span class="pill">${ic('ic-crown', 12)}</span>` : ''}
                  ${mon.threatStars ? `<span class="pill tnum">${esc(mon.threatStars)}</span>` : ''}
                  ${questCount ? `<span class="pill tnum">クエ ${questCount}</span>` : ''}
                </span>
              </div>
              <div class="weak-row">
                <span class="muted">弱点</span>
                ${topWeak.length ? topWeak.map(([el, v]) => `<span>${elemIcon(el, 14)}${v >= 3 ? '◎' : '○'}</span>`).join('') : '<span class="muted">—</span>'}
                ${needed.materials.length ? `<span class="pill pill-alert tnum">目標素材 ${needed.materials.length}</span>` : ''}
              </div>
              <div class="hitzone-row">
                <span class="${mainDmg === 'slash' ? 'is-main' : ''}">斬:${esc(hz.slash || '-')}</span>
                <span class="${mainDmg === 'blunt' ? 'is-main' : ''}">打:${esc(hz.blunt || '-')}</span>
                <span class="${mainDmg === 'ammo' ? 'is-main' : ''}">弾:${esc(hz.ammo || '-')}</span>
              </div>
            </div>
          </button>
        </article>
      `;
    };

    const renderList = () => {
      const pack = store.pack;
      const reqs = aggregateRequirements(data, pack, 'all');
      const mainWpnObj = (data.meta.weaponTypes || []).find((w) => w.id === pack.profile.primaryWeapon);
      const mainDmg = mainWpnObj?.dmg || 'slash';
      const q = query.trim().toLowerCase();

      const matched = sortByPower(
        (data.monsters || []).filter((mon) => {
          if (speciesFilter !== 'all' && (mon.species || 'その他') !== speciesFilter) return false;
          if (fieldFilter !== 'all' && !(mon.fields || []).includes(fieldFilter)) return false;
          if (q && !`${mon.name} ${mon.species} ${mon.tips || ''}`.toLowerCase().includes(q)) return false;
          return true;
        })
      );

      if (!matched.length) {
        return `
          <div class="empty-state">
            <p>一致するモンスターが見つかりません。</p>
            <button type="button" class="btn-primary" data-mon-reset>フィルタをリセット</button>
          </div>
        `;
      }

      if (viewMode === 'strength' || speciesFilter !== 'all') {
        return `<div class="monster-grid">${matched.map((m) => renderCard(m, pack, reqs, mainDmg)).join('')}</div>`;
      }

      // Grouped by Species Category (categories & members both ordered in ascending strength)
      const groups = new Map();
      for (const mon of matched) {
        const sp = mon.species || 'その他';
        if (!groups.has(sp)) groups.set(sp, []);
        groups.get(sp).push(mon);
      }

      const orderedKeys = [...groups.keys()].sort((a, b) => {
        const ia = SPECIES_ORDER.indexOf(a);
        const ib = SPECIES_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

      return orderedKeys.map((sp) => {
        const list = groups.get(sp);
        return `
          <section style="margin-bottom:10px;">
            <div class="sec-head">
              <h2 class="sec-title">${esc(sp)}</h2>
              <span class="pill tnum">${list.length}体</span>
            </div>
            <div class="monster-grid">
              ${list.map((m) => renderCard(m, pack, reqs, mainDmg)).join('')}
            </div>
          </section>
        `;
      }).join('');
    };

    const render = () => {
      const fields = Object.entries(data.meta.fields || {});
      const { list: speciesList, counts: speciesCounts } = getOrderedSpecies();

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">モンスター図鑑</h1>
          <div class="page-head-actions">
            <div class="seg-group" aria-label="表示切替">
              <button type="button" class="seg-btn" style="min-height:32px;padding:0 10px;font-size:12px;" data-mon-mode="category" aria-pressed="${viewMode === 'category'}">種族別</button>
              <button type="button" class="seg-btn" style="min-height:32px;padding:0 10px;font-size:12px;" data-mon-mode="strength" aria-pressed="${viewMode === 'strength'}">強さ順</button>
            </div>
          </div>
        </div>
        <div class="search-row">
          <div class="search-box">
            ${ic('ic-search', 16)}
            <input type="search" class="search-input" id="mon-search-input" placeholder="モンスター名・種族で検索..." value="${esc(query)}">
          </div>
        </div>
        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-mon-species="all" aria-pressed="${speciesFilter === 'all'}">全種族 (${data.monsters.length})</button>
            ${speciesList.map((sp) => `
              <button type="button" class="quick-chip" data-mon-species="${esc(sp)}" aria-pressed="${speciesFilter === sp}">${esc(sp)} (${speciesCounts.get(sp)})</button>
            `).join('')}
          </div>
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-mon-field="all" aria-pressed="${fieldFilter === 'all'}">全フィールド</button>
            ${fields.map(([id, f]) => `
              <button type="button" class="quick-chip" data-mon-field="${esc(id)}" aria-pressed="${fieldFilter === id}">${esc(f.name)}</button>
            `).join('')}
          </div>
        </div>
        <div id="mon-list-root">${renderList()}</div>
      `;
    };

    render();
    store.subscribe(() => {
      const root = container.querySelector('#mon-list-root');
      if (root) root.innerHTML = renderList();
    }, signal);

    container.addEventListener('input', (e) => {
      if (e.target.id === 'mon-search-input') {
        query = e.target.value;
        const root = container.querySelector('#mon-list-root');
        if (root) root.innerHTML = renderList();
      }
    }, { signal });

    container.addEventListener('click', (e) => {
      const openBtn = e.target.closest('button[data-mon-open]');
      if (openBtn) { router.navigate('monsters', { param: openBtn.dataset.monOpen }); return; }
      const modeBtn = e.target.closest('button[data-mon-mode]');
      if (modeBtn) { viewMode = modeBtn.dataset.monMode; render(); return; }
      const sBtn = e.target.closest('button[data-mon-species]');
      if (sBtn) { speciesFilter = sBtn.dataset.monSpecies; render(); return; }
      const fBtn = e.target.closest('button[data-mon-field]');
      if (fBtn) { fieldFilter = fBtn.dataset.monField; render(); return; }
      if (e.target.closest('button[data-mon-reset]')) { query = ''; fieldFilter = 'all'; speciesFilter = 'all'; render(); }
    }, { signal });
  }
};
