/**
 * js/views/monsterView.js — Monster Specimen Guide List + Dynamic Detail View loader
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import { aggregateRequirements, getMonsterNeededInfo, isStageUnlocked } from '../calculator.js';

export const monsterView = {
  id: 'monsters',
  label: 'モンスター図鑑',
  icon: 'ic-book-open',
  order: 4,

  async mount(container, ctx) {
    if (ctx.param) {
      const { mountMonsterDetail } = await import('./monsterDetail.js');
      return mountMonsterDetail(container, ctx, decodeURIComponent(ctx.param));
    }

    const { store, data, signal, router } = ctx;
    let query = '';
    let fieldFilter = 'all';

    const renderList = () => {
      const pack = store.pack;
      const spoilerOn = store.state.settings.spoilerFilterEnabled;
      const curStage = pack.profile.currentStage;
      const reqs = aggregateRequirements(data, pack, 'now');
      const mainWpnObj = (data.meta.weaponTypes || []).find((w) => w.id === pack.profile.primaryWeapon);
      const mainDmg = mainWpnObj?.dmg || 'slash';
      const q = query.trim().toLowerCase();

      const cards = [];
      let hiddenCount = 0;

      for (const mon of data.monsters) {
        if (fieldFilter !== 'all' && !(mon.fields || []).includes(fieldFilter)) continue;
        const unlocked = isStageUnlocked(data, mon.unlockStage, curStage, spoilerOn);

        if (!unlocked) {
          if (q) { hiddenCount++; continue; }
          cards.push(`
            <div class="spoiler-seal">
              <span>${ic('ic-lock', 16)} ？？？（未到達ステージ）</span>
              <span class="pill">${esc(mon.species)}</span>
            </div>
          `);
          continue;
        }

        if (q && !`${mon.name} ${mon.species} ${mon.tips}`.toLowerCase().includes(q)) continue;

        const needed = getMonsterNeededInfo(mon.id, data, reqs);
        const topWeak = Object.entries(mon.weaknesses || {})
          .filter(([, v]) => v >= 2)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2);
        const note = pack.monsterNotes[mon.id] || {};
        const hz = mon.bestHitzones || {};

        cards.push(`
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
                  <span style="display:inline-flex;gap:4px;align-items:center;">
                    ${note.smallCrown || note.largeCrown ? `<span class="pill">${ic('ic-crown', 12)}</span>` : ''}
                    <span class="pill">${esc(mon.species)}</span>
                  </span>
                </div>
                <div class="weak-row">
                  <span class="muted">弱点</span>
                  ${topWeak.length ? topWeak.map(([el, v]) => `<span>${elemIcon(el, 14)}${v >= 3 ? '◎' : '○'}</span>`).join('') : '<span class="muted">—</span>'}
                  ${needed.materials.length ? `<span class="pill tnum">目標素材 ${needed.materials.length}</span>` : ''}
                </div>
                <div class="hitzone-row">
                  <span class="${mainDmg === 'slash' ? 'is-main' : ''}">斬:${esc(hz.slash || '-')}</span>
                  <span class="${mainDmg === 'blunt' ? 'is-main' : ''}">打:${esc(hz.blunt || '-')}</span>
                  <span class="${mainDmg === 'ammo' ? 'is-main' : ''}">弾:${esc(hz.ammo || '-')}</span>
                </div>
              </div>
            </button>
          </article>
        `);
      }

      if (!cards.length) {
        return `
          <div class="empty-state">
            <p>一致するモンスターが見つかりません。</p>
            ${hiddenCount > 0 ? `<p class="tnum" style="color:var(--text-primary);font-weight:600;">進行度フィルターにより ${hiddenCount} 件が非表示中です。</p>` : ''}
            <button type="button" class="btn-primary" data-mon-reset>フィルタをリセット</button>
          </div>
        `;
      }
      return `<div class="monster-grid">${cards.join('')}</div>`;
    };

    const render = () => {
      const fields = Object.entries(data.meta.fields || {});
      container.innerHTML = `
        <h1 style="margin-bottom:8px;">モンスター図鑑</h1>
        <div class="search-row" style="padding-top:0;padding-bottom:6px;">
          <div class="search-box">
            ${ic('ic-search', 16)}
            <input type="search" class="search-input" id="mon-search-input" placeholder="モンスター名・種族で検索..." value="${esc(query)}">
          </div>
        </div>
        <div class="quick-row">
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
      const fBtn = e.target.closest('button[data-mon-field]');
      if (fBtn) { fieldFilter = fBtn.dataset.monField; render(); return; }
      if (e.target.closest('button[data-mon-reset]')) { query = ''; fieldFilter = 'all'; render(); }
    }, { signal });
  }
};
