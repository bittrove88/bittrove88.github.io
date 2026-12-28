/**
 * js/views/progressView.js — Story Progress & Quests (with Boss & Material Links)
 * Zero story hiding: all story chapters & all non-story quests are visible at all times.
 * Checking/unchecking story milestones automatically syncs currentStage for craftable-weapon filtering.
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import { aggregateRequirements, getQuestMaterialIds, getStageOrder, isStageUnlocked } from '../calculator.js';

const QUEST_CATS = [
  ['all', 'すべて'],
  ['free', 'フリー'],
  ['side', 'サイド'],
  ['tempered', '歴戦'],
  ['event', 'イベ・TU'],
  ['gathering', '採集']
];

const QUEST_CAT_LABELS = Object.fromEntries(QUEST_CATS);

export const progressView = {
  id: 'progress',
  label: 'クエスト＆進捗',
  icon: 'ic-list-checks',
  order: 2,

  mount(container, ctx) {
    const { store, data, signal, expanded, router } = ctx;
    if (expanded.size === 0) expanded.add('phase_low');

    const qTab = ctx.params?.get('tab');
    let tab = (qTab === 'quests' || qTab === 'story') ? qTab : 'story'; // 'story' | 'quests'
    let questCat = 'all';
    let onlyNeeded = false;
    let query = '';

    const stageShort = (id) => (data.meta?.stages || []).find((s) => s.id === id)?.label?.split(/[\s（(]/)[0] || id;

    const renderQuestsList = () => {
      const pack = store.pack;
      const doneSet = new Set(pack.progress.completedIds || []);
      const curStage = pack.profile.currentStage;
      const reqs = aggregateRequirements(data, pack, 'all');
      const neededMatMap = new Map(reqs.materials.map((m) => [m.materialId, m]));
      const qLower = query.trim().toLowerCase();

      const quests = (data.quests || []).filter((q) => {
        if (questCat !== 'all' && q.category !== questCat) return false;
        const matIds = [...getQuestMaterialIds(q, data)];
        const hasNeeded = matIds.some((mid) => neededMatMap.has(mid));
        if (onlyNeeded && !hasNeeded) return false;
        if (qLower) {
          const fieldName = data.meta?.fields?.[q.field]?.name || q.field;
          const monsTxt = (q.monsterIds || []).map((id) => data.byId.monsters.get(id)?.name || '').join(' ');
          const matsTxt = matIds.map((id) => data.byId.materials.get(id)?.name || '').join(' ');
          const hay = `${q.title} ${q.note || ''} ${fieldName} ${monsTxt} ${matsTxt}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

      if (!quests.length) {
        return `
          <div class="empty-state">
            <p>${onlyNeeded ? '現在チェック中の ★ 目標装備に対応するクエストがありません。武器に ★ を付けるかフィルタを解除してください。' : '一致するクエストが見つかりません。'}</p>
            <button type="button" class="btn-primary" data-pg="reset-q">フィルタをリセット</button>
          </div>
        `;
      }

      return `<div class="list-stack">${quests.map((q) => {
        const checked = doneSet.has(q.id);
        const fieldName = data.meta?.fields?.[q.field]?.name || q.field;
        const unlocked = isStageUnlocked(data, q.unlockStage, curStage, true);
        const monsters = (q.monsterIds || []).map((id) => data.byId.monsters.get(id)).filter(Boolean);
        const matIds = [...getQuestMaterialIds(q, data)];
        const matchedNeededCount = matIds.filter((id) => neededMatMap.has(id)).length;

        return `
          <div class="list-row" style="padding:10px 0;">
            <div style="display:flex;align-items:flex-start;gap:10px;">
              <button type="button" class="check-box" data-pg="toggle-item" data-id="${esc(q.id)}" aria-pressed="${checked}" aria-label="${esc(q.title)}">
                ${checked ? ic('ic-check', 18) : ''}
              </button>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                  <span class="pill ${matchedNeededCount > 0 ? 'pill-inv' : ''}">${esc(QUEST_CAT_LABELS[q.category] || q.category)} ${esc(q.stars || '')}</span>
                  <span class="pill">${esc(fieldName)}</span>
                  <span class="pill">${esc(stageShort(q.unlockStage))}${unlocked ? '' : '〜'}</span>
                  ${matchedNeededCount > 0 ? `<span class="pill pill-alert tnum">★目標素材 ${matchedNeededCount}種</span>` : ''}
                </div>
                <strong style="font-size:14px;${checked ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${esc(q.title)}</strong>
                ${monsters.length ? `
                  <div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px;">
                    <span class="muted" style="font-size:12px;font-weight:700;">ボス:</span>
                    ${monsters.map((mon) => {
                      const topWeak = Object.entries(mon.weaknesses || {}).filter(([, v]) => v >= 3).slice(0, 1);
                      return `<button type="button" class="mon-link-pill" data-pg="go-mon" data-mon="${esc(mon.id)}">
                        ${esc(mon.name)}${topWeak.map(([el]) => `${elemIcon(el, 12)}◎`).join('')}
                      </button>`;
                    }).join('')}
                  </div>
                ` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                  <span class="muted" style="font-size:11px;font-weight:700;">獲得素材:</span>
                  ${matIds.map((mid) => {
                    const mat = data.byId.materials.get(mid);
                    const req = neededMatMap.get(mid);
                    if (!mat) return '';
                    return req
                      ? `<span class="pill pill-alert tnum">★${esc(mat.name)} ×${req.needed}</span>`
                      : `<span class="pill">${esc(mat.name)}</span>`;
                  }).join('')}
                </div>
                ${q.note ? `<div class="muted" style="font-size:12px;">${esc(q.note)}</div>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    };

    const render = () => {
      const pack = store.pack;
      const curStage = pack.profile.currentStage;
      const doneSet = new Set(pack.progress.completedIds || []);

      const allQuests = data.quests || [];
      const qDone = allQuests.filter((q) => doneSet.has(q.id)).length;
      const allStory = (data.progress?.phases || []).flatMap((p) => p.items || []);
      const sDone = allStory.filter((i) => doneSet.has(i.id)).length;

      let bodyHtml = '';

      if (tab === 'quests') {
        bodyHtml = `
          <div class="search-row" style="padding-top:8px;padding-bottom:4px;">
            <div class="search-box">
              ${ic('ic-search', 16)}
              <input type="search" class="search-input" id="pg-quest-search" placeholder="クエスト名・ボス・素材・フィールドで検索..." value="${esc(query)}">
            </div>
          </div>
          <div class="quick-row">
            <div class="quick-scroll">
              <button type="button" class="quick-chip" data-pg="toggle-needed" aria-pressed="${onlyNeeded}">★ 目標素材あり</button>
              ${QUEST_CATS.map(([k, lbl]) => `
                <button type="button" class="quick-chip" data-pg="q-cat" data-val="${k}" aria-pressed="${questCat === k}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div id="pg-quests-root">${renderQuestsList()}</div>
        `;
      } else if (tab === 'story') {
        const stages = data.meta.stages || [];
        bodyHtml = `
          <div style="padding:10px 0;border-bottom:1px solid var(--border-hairline);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12px;color:var(--text-muted);">現在の進行度（今作れる装備フィルタ連動）</span>
            <select class="quick-stage-select" id="pg-stage-select" aria-label="現在のストーリー進行度">
              ${stages.map((s) => `<option value="${esc(s.id)}" ${curStage === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>
          </div>
          ${(data.progress?.phases || []).map((ph) => {
            const items = ph.items || [];
            const total = items.length;
            const done = items.filter((i) => doneSet.has(i.id)).length;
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
                    ${items.map((it) => {
                      const checked = doneSet.has(it.id);
                      const isSide = ph.id === 'phase_side';
                      const isCur = !isSide && it.unlockStage === curStage;
                      return `
                        <div class="progress-row">
                          <button type="button" class="check-box" data-pg="toggle-item" data-id="${esc(it.id)}" aria-pressed="${checked}" aria-label="${esc(it.title)}">
                            ${checked ? ic('ic-check', 18) : ''}
                          </button>
                          <div style="flex:1;min-width:0;">
                            <div style="font-size:13px;font-weight:600;${checked ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${esc(it.title)}</div>
                            <div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                              <span class="pill">${isSide ? `解放目安 ${esc(stageShort(it.unlockStage))}` : esc(stageShort(it.unlockStage))}</span>
                              ${it.priority === 'essential' ? '<span class="pill pill-inv">必須解放</span>' : '<span class="pill">やり込み</span>'}
                              ${isCur ? '<span class="pill pill-owned">現在進行度</span>' : ''}
                            </div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
              </section>
            `;
          }).join('')}
        `;
      }

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">クエスト＆進捗</h1>
          <div class="page-head-actions">
            <span class="pill tnum">${sDone + qDone}/${allStory.length + allQuests.length} 達成</span>
          </div>
        </div>
        <div class="cat-tabs" role="tablist" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:6px;">
          <button type="button" class="cat-tab tnum" role="tab" data-pg="tab" data-val="story" aria-selected="${tab === 'story'}">ストーリー (${sDone}/${allStory.length})</button>
          <button type="button" class="cat-tab tnum" role="tab" data-pg="tab" data-val="quests" aria-selected="${tab === 'quests'}">クエスト (${qDone}/${allQuests.length})</button>
        </div>
        ${bodyHtml}
      `;
    };

    render();
    store.subscribe(() => {
      if (tab === 'quests' && document.activeElement?.id === 'pg-quest-search') {
        const root = container.querySelector('#pg-quests-root');
        if (root) { root.innerHTML = renderQuestsList(); return; }
      }
      render();
    }, signal);

    container.addEventListener('input', (e) => {
      if (e.target.id === 'pg-quest-search') {
        query = e.target.value;
        const root = container.querySelector('#pg-quests-root');
        if (root) root.innerHTML = renderQuestsList();
      }
    }, { signal });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'pg-stage-select') {
        const st = e.target.value;
        store.mutate((_, p) => { p.profile.currentStage = st; });
        ctx.toast.showSimple(`進行度を ${stageShort(st)} に更新しました（今作れる装備フィルタに反映）`);
      }
    }, { signal });

    const mainStoryItems = (data.progress?.phases || [])
      .filter((ph) => ph.id !== 'phase_side')
      .flatMap((ph) => ph.items || []);
    const itemStageById = new Map(mainStoryItems.filter((it) => it.unlockStage).map((it) => [it.id, it.unlockStage]));

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-pg]');
      if (!btn) return;
      const act = btn.dataset.pg;
      const id = btn.dataset.id;

      if (act === 'tab') { tab = btn.dataset.val; render(); return; }
      if (act === 'q-cat') { questCat = btn.dataset.val; render(); return; }
      if (act === 'toggle-needed') { onlyNeeded = !onlyNeeded; render(); return; }
      if (act === 'reset-q') { questCat = 'all'; onlyNeeded = false; query = ''; render(); return; }
      if (act === 'go-mon') { router.navigate('monsters', { param: btn.dataset.mon }); return; }
      if (act === 'toggle-ph') {
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        render();
      } else if (act === 'toggle-item') {
        let syncedStage = null;
        store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          const checkingOn = !set.has(id);
          if (checkingOn) {
            set.add(id);
          } else {
            set.delete(id);
          }
          p.progress.completedIds = [...set];
          // For main story items (not side missions), sync currentStage from highest checked milestone
          if (itemStageById.has(id)) {
            let maxStage = 'ch1';
            let maxOrd = getStageOrder(data, 'ch1');
            for (const [mid, st] of itemStageById.entries()) {
              if (!set.has(mid)) continue;
              const ord = getStageOrder(data, st);
              if (ord > maxOrd) {
                maxOrd = ord;
                maxStage = st;
              }
            }
            if (p.profile.currentStage !== maxStage) {
              p.profile.currentStage = maxStage;
              syncedStage = maxStage;
            }
          }
        });
        if (syncedStage) {
          ctx.toast.showSimple(`進行度を ${stageShort(syncedStage)} に更新しました（今作れる装備フィルタに反映）`);
        }
      }
    }, { signal });
  }
};
