/**
 * js/views/quickTipsModal.js — Dynamically imported Guild Quick-Tips <dialog>
 * Tabs: [焚き火料理 (favorite pin + add recipe)] [やられ対策] [安全キャンプ]
 */

import { esc, ic } from '../utils/dom.js';

export function openQuickTipsModal(ctx, initialTab = 'meals') {
  const { store, data } = ctx;
  const dialog = document.getElementById('tips-dialog');
  let tab = initialTab || 'meals';
  let showAddForm = false;

  const render = () => {
    const tips = data.tips || {};
    const favs = new Set(store.pack.favoriteMeals || []);
    const allMeals = [...(store.pack.customMeals || []), ...(tips.meals || [])]
      .sort((a, b) => (favs.has(b.id) ? 1 : 0) - (favs.has(a.id) ? 1 : 0));

    let body = '';
    if (tab === 'meals') {
      body = `
        <div class="list-stack">
          ${allMeals.map((m) => {
            const isFav = favs.has(m.id);
            return `
              <div class="list-row" style="padding:10px 0;display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <strong>${esc(m.name)}</strong>
                    ${m.tag ? `<span class="pill">${esc(m.tag)}</span>` : ''}
                  </div>
                  <div style="font-size:13px;margin-top:2px;">${esc(m.ingredients)}</div>
                  <div class="muted" style="font-size:12px;">${esc(m.effect)}</div>
                </div>
                <button type="button" class="chip-state sq-btn" data-qt="fav" data-id="${esc(m.id)}" data-state="${isFav ? 'now' : 'none'}" aria-label="お気に入り">${isFav ? '★' : '☆'}</button>
              </div>
            `;
          }).join('')}
        </div>
        ${showAddForm ? `
          <form id="qt-meal-form" style="display:flex;flex-direction:column;gap:8px;padding-top:12px;">
            <input type="text" class="field-input" name="name" placeholder="マイレシピ名（例：対ゴグマ火力飯）" required>
            <input type="text" class="field-input" name="ingredients" placeholder="食材（例：肉＋チーズ＋ハーブ）" required>
            <input type="text" class="field-input" name="effect" placeholder="効果メモ">
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn-outline" style="flex:1;" data-qt="toggle-add">キャンセル</button>
              <button type="submit" class="btn-primary" style="flex:1;">レシピ保存</button>
            </div>
          </form>
        ` : `<button type="button" class="btn-outline btn-full" data-qt="toggle-add" style="margin-top:10px;">＋ マイレシピを追加</button>`}
      `;
    } else if (tab === 'ailments') {
      body = `
        <div class="list-stack">
          ${(tips.ailments || []).map((a) => `
            <div class="list-row" style="padding:10px 0;">
              <strong style="font-size:14px;">${esc(a.name)}</strong>
              <div style="font-size:13px;margin-top:4px;"><strong>解除：</strong>${esc(a.cure)}</div>
              <div class="muted" style="font-size:12px;margin-top:2px;">${esc(a.note)}</div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      body = `
        <div class="list-stack">
          ${(tips.safeCamps || []).map((c) => `
            <div class="list-row" style="padding:10px 0;">
              <strong>${esc(c.field)}</strong>
              <div style="font-size:13px;margin-top:2px;">${esc(c.areas)}</div>
              <div class="muted" style="font-size:12px;margin-top:2px;">${esc(c.tip)}</div>
            </div>
          `).join('')}
        </div>
      `;
    }

    dialog.innerHTML = `
      <div class="mat-panel-head">
        <strong>${ic('ic-compass', 18)} ギルド手帳（早見表）</strong>
        <button type="button" class="icon-btn" data-qt="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
      </div>
      <div class="cat-tabs" style="grid-template-columns:repeat(3,1fr);">
        <button type="button" class="cat-tab" data-qt="tab" data-val="meals" aria-selected="${tab === 'meals'}">焚き火料理</button>
        <button type="button" class="cat-tab" data-qt="tab" data-val="ailments" aria-selected="${tab === 'ailments'}">やられ対策</button>
        <button type="button" class="cat-tab" data-qt="tab" data-val="camps" aria-selected="${tab === 'camps'}">安全キャンプ</button>
      </div>
      <div class="mat-panel-body">${body}</div>
    `;
  };

  const cleanup = () => {
    dialog.removeEventListener('click', onClick);
    dialog.removeEventListener('submit', onSubmit);
  };
  const onClick = (e) => {
    if (e.target === dialog) { dialog.close(); cleanup(); return; }
    const btn = e.target.closest('button[data-qt]');
    if (!btn) return;
    const act = btn.dataset.qt;
    if (act === 'close') { dialog.close(); cleanup(); return; }
    if (act === 'tab') { tab = btn.dataset.val; render(); return; }
    if (act === 'toggle-add') { showAddForm = !showAddForm; render(); return; }
    if (act === 'fav') {
      const id = btn.dataset.id;
      store.mutate((_, p) => {
        const set = new Set(p.favoriteMeals);
        if (set.has(id)) set.delete(id); else set.add(id);
        p.favoriteMeals = [...set];
      });
      render();
    }
  };
  const onSubmit = (e) => {
    if (e.target.id !== 'qt-meal-form') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const id = `meal_custom_${Date.now().toString(36)}`;
    store.mutate((_, p) => {
      p.customMeals.unshift({
        id,
        name: String(fd.get('name') || '').trim(),
        ingredients: String(fd.get('ingredients') || '').trim(),
        effect: String(fd.get('effect') || '').trim(),
        tag: 'マイ'
      });
      p.favoriteMeals.push(id);
    });
    showAddForm = false;
    render();
  };

  dialog.addEventListener('click', onClick);
  dialog.addEventListener('submit', onSubmit);
  render();
  dialog.showModal();
}
