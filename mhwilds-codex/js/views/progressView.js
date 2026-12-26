/**
 * js/views/progressView.js — Story/TU Progress, Essential vs Optional Side Quests,
 * 5-Field Pop-up Camps (CVD-safe safety badges + active X/Y limit) & Custom Tasks.
 */

import { esc, ic } from '../utils/dom.js';
import { isStageUnlocked } from '../calculator.js';

const SAFETY_META = {
  safe:   { label: '安全(安)', cls: 'pill-owned' },
  normal: { label: '普通(普)', cls: '' },
  danger: { label: '危険(▲危)', cls: 'pill-alert' }
};

export const progressView = {
  id: 'progress',
  label: '攻略進捗',
  icon: 'ic-list-checks',
  order: 3,

  mount(container, ctx) {
    const { store, data, signal, expanded } = ctx;
    if (expanded.size === 0) expanded.add('phase_low');

    const render = () => {
      const pack = store.pack;
      const spoilerOn = store.state.settings.spoilerFilterEnabled;
      const curStage = pack.profile.currentStage;
      const doneSet = new Set(pack.progress.completedIds || []);
      const discSet = new Set(pack.progress.discoveredCampIds || []);
      const actSet = new Set(pack.progress.activeCampIds || []);

      const phasesHtml = (data.progress?.phases || []).map((ph) => {
        const phUnlocked = isStageUnlocked(data, ph.unlockStage, curStage, spoilerOn);
        const visibleItems = (ph.items || []).filter((it) =>
          doneSet.has(it.id) || isStageUnlocked(data, it.unlockStage, curStage, spoilerOn)
        );
        if (!phUnlocked && visibleItems.length === 0) {
          return `<div class="spoiler-seal"><span>${ic('ic-lock', 16)} ${esc(ph.title)}（未到達ステージ）</span></div>`;
        }
        const total = visibleItems.length;
        const done = visibleItems.filter((i) => doneSet.has(i.id)).length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        const isOpen = expanded.has(ph.id);

        return `
          <section class="list-row" style="padding:4px 0;">
            <button type="button" class="armor-row-head" data-pg="toggle-ph" data-id="${esc(ph.id)}" aria-expanded="${isOpen}">
              <span class="armor-title-wrap">
                <strong class="armor-name">${esc(ph.title)}</strong>
                <span class="pill tnum">${done}/${total}</span>
                ${pct === 100 && total > 0 ? '<span class="guild-complete-stamp">✓ 100%</span>' : ''}
              </span>
              <span class="muted">${isOpen ? '▴' : '▾'}</span>
            </button>
            ${isOpen ? `
              <div class="list-stack" style="padding-left:4px;">
                ${visibleItems.map((it) => {
                  const checked = doneSet.has(it.id);
                  return `
                    <div class="progress-row">
                      <button type="button" class="check-box" data-pg="toggle-item" data-id="${esc(it.id)}" aria-pressed="${checked}" aria-label="${esc(it.title)}">
                        ${checked ? ic('ic-check', 18) : ''}
                      </button>
                      <div style="flex:1;min-width:0;">
                        <div style="font-size:13px;font-weight:600;${checked ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${esc(it.title)}</div>
                        <div style="margin-top:2px;display:flex;gap:4px;">
                          ${it.priority === 'essential' ? '<span class="pill pill-inv">必須解放</span>' : '<span class="pill">やり込み</span>'}
                        </div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </section>
        `;
      }).join('');

      // Pop-up Camps grouped by 5 fields
      const campsByField = new Map();
      for (const c of data.progress?.camps || []) {
        if (!campsByField.has(c.field)) campsByField.set(c.field, []);
        campsByField.get(c.field).push(c);
      }
      const campsOpen = expanded.has('sec_camps');
      const campsHtml = `
        <section class="list-row" style="padding:4px 0;">
          <button type="button" class="armor-row-head" data-pg="toggle-ph" data-id="sec_camps" aria-expanded="${campsOpen}">
            <span class="armor-title-wrap">
              <strong class="armor-name">簡易キャンプ管理（5フィールド）</strong>
              <span class="pill tnum">設営 ${actSet.size}</span>
            </span>
            <span class="muted">${campsOpen ? '▴' : '▾'}</span>
          </button>
          ${campsOpen ? `
            <div style="display:flex;flex-direction:column;gap:10px;padding:6px 0 10px;">
              ${[...campsByField.entries()].map(([fid, list]) => {
                const fMeta = data.meta.fields?.[fid] || { name: fid, campLimit: 5 };
                const activeCount = list.filter((c) => actSet.has(c.id)).length;
                return `
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
                      <strong>${esc(fMeta.name)}</strong>
                      <span class="pill tnum">設営中 ${activeCount} / 上限${fMeta.campLimit}</span>
                    </div>
                    ${list.map((c) => {
                      const sm = SAFETY_META[c.safety] || SAFETY_META.normal;
                      const isDisc = discSet.has(c.id);
                      const isAct = actSet.has(c.id);
                      return `
                        <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                          <div style="min-width:0;flex:1;">
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                              <strong style="font-size:13px;">${esc(c.area)}</strong>
                              <span class="pill ${sm.cls}">${sm.label}</span>
                            </div>
                            <div class="muted" style="font-size:12px;">${esc(c.note)}</div>
                          </div>
                          <div style="display:flex;gap:4px;">
                            <button type="button" class="chip-state" style="padding:0 10px;" data-pg="camp-disc" data-id="${esc(c.id)}" data-state="${isDisc ? 'owned' : 'none'}">${isDisc ? '✓ 発見' : '発見'}</button>
                            <button type="button" class="chip-state" style="padding:0 10px;" data-pg="camp-act" data-id="${esc(c.id)}" data-field="${esc(fid)}" data-limit="${fMeta.campLimit}" data-state="${isAct ? 'now' : 'none'}">${isAct ? '★ 設営中' : '設営'}</button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </section>
      `;

      // Custom Tasks
      const customTasks = pack.progress.customTasks || [];
      const customHtml = `
        <div class="sec-head">
          <h2 class="sec-title">カスタム攻略メモ・タスク</h2>
          <span class="pill tnum">${customTasks.filter((t) => t.done).length}/${customTasks.length}</span>
        </div>
        <form id="custom-task-form" style="display:flex;gap:6px;padding:10px 0;">
          <input type="text" class="field-input" id="custom-task-input" placeholder="例: アルシュベルド調査クエ確保 / ローカル周回予定..." maxlength="100">
          <button type="submit" class="btn-primary" style="flex-shrink:0;">＋ 追加</button>
        </form>
        ${customTasks.length ? `
          <div class="list-stack">
            ${customTasks.map((t) => `
              <div class="progress-row">
                <button type="button" class="check-box" data-pg="ct-toggle" data-id="${esc(t.id)}" aria-pressed="${Boolean(t.done)}">
                  ${t.done ? ic('ic-check', 18) : ''}
                </button>
                <span style="flex:1;font-size:13px;${t.done ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${esc(t.title)}</span>
                <button type="button" class="icon-btn" data-pg="ct-del" data-id="${esc(t.id)}" aria-label="削除">${ic('ic-x', 16)}</button>
              </div>
            `).join('')}
          </div>
        ` : '<div class="empty-state" style="padding:12px 0;"><p>自分だけの周回メモややり込みタスクを自由に追加できます。</p></div>'}
      `;

      container.innerHTML = `
        <h1 style="margin-bottom:8px;">攻略進捗</h1>
        ${phasesHtml}
        ${campsHtml}
        ${customHtml}
      `;
    };

    render();
    store.subscribe(render, signal);

    container.addEventListener('submit', (e) => {
      if (e.target.id !== 'custom-task-form') return;
      e.preventDefault();
      const input = container.querySelector('#custom-task-input');
      const title = input?.value.trim();
      if (!title) return;
      store.mutate((_, p) => {
        p.progress.customTasks.unshift({ id: `ct_${Date.now().toString(36)}`, title, done: false });
      });
    }, { signal });

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-pg]');
      if (!btn) return;
      const act = btn.dataset.pg;
      const id = btn.dataset.id;

      if (act === 'toggle-ph') {
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        render();
      } else if (act === 'toggle-item') {
        store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          if (set.has(id)) set.delete(id); else set.add(id);
          p.progress.completedIds = [...set];
        });
      } else if (act === 'camp-disc') {
        store.mutate((_, p) => {
          const set = new Set(p.progress.discoveredCampIds);
          if (set.has(id)) set.delete(id); else set.add(id);
          p.progress.discoveredCampIds = [...set];
        });
      } else if (act === 'camp-act') {
        const fid = btn.dataset.field;
        const limit = Number(btn.dataset.limit || 5);
        const fieldCampIds = new Set((data.progress?.camps || []).filter((c) => c.field === fid).map((c) => c.id));
        const curAct = new Set(store.pack.progress.activeCampIds);
        if (!curAct.has(id)) {
          const curFieldCount = [...curAct].filter((x) => fieldCampIds.has(x)).length;
          if (curFieldCount >= limit) {
            ctx.toast.showSimple(`このフィールドの設営上限（${limit}箇所）に達しています`);
            return;
          }
        }
        store.mutate((_, p) => {
          const set = new Set(p.progress.activeCampIds);
          const disc = new Set(p.progress.discoveredCampIds);
          if (set.has(id)) set.delete(id);
          else { set.add(id); disc.add(id); }
          p.progress.activeCampIds = [...set];
          p.progress.discoveredCampIds = [...disc];
        });
      } else if (act === 'ct-toggle') {
        store.mutate((_, p) => {
          const t = p.progress.customTasks.find((x) => x.id === id);
          if (t) t.done = !t.done;
        });
      } else if (act === 'ct-del') {
        const prev = structuredClone(store.state);
        store.mutate((_, p) => {
          p.progress.customTasks = p.progress.customTasks.filter((x) => x.id !== id);
        });
        ctx.toast.showUndo('カスタムタスクを削除しました', {
          onUndo: () => store.restoreSnapshot(prev)
        });
      }
    }, { signal });
  }
};
