/**
 * js/views/hubView.js — Next-Weapon & Recommended Hunting Grounds Hub
 * - Story-stage auto-filter for craftable weapons (ZERO story/monster hiding!)
 * - Section 1: これから作るべきおすすめ武器 (with inline 倒す相手 & 必要素材 + 1-tap ★/✓)
 * - Section 2: おすすめの狩場 (auto-generated from checked ★ weapons: quests, fields, bosses & materials)
 * - Section 3: 進捗・コレクションサマリ
 */

import { esc, ic, elemIcon, sharpnessBar } from '../utils/dom.js';
import {
  aggregateRequirements,
  recommendNextWeapons,
  computeCollectionStats
} from '../calculator.js';
import { cycleWishlistItem, markEquipmentOwned } from '../components/actions.js';

const STAGE_PRESETS = [
  { id: 'ch1', label: '下位 Ch.1から' },
  { id: 'ch4', label: '上位 Ch.4から' },
  { id: 'hr_end', label: 'HR解放〜歴戦' },
  { id: 'tu4', label: 'TU4まで全開放' }
];

const QUEST_CAT_LABELS = {
  free: 'フリー',
  side: 'サイド',
  tempered: '歴戦',
  event: 'イベ・TU',
  gathering: '採集'
};

export const hubView = {
  id: 'hub',
  label: 'ホーム',
  icon: 'ic-home',
  order: 1,

  mount(container, ctx) {
    const { store, data, signal, router } = ctx;
    let profileOpen = false;
    let draftStage = store.pack.profile.currentStage || 'ch1';
    let draftW1 = store.pack.profile.primaryWeapon || 'great_sword';
    let draftW2 = store.pack.profile.secondaryWeapon || 'bow';

    const render = () => {
      const pack = store.pack;
      const prof = pack.profile;
      const stages = data.meta.stages || [];
      const curStageObj = stages.find((s) => s.id === prof.currentStage) || stages[0];
      const reqs = aggregateRequirements(data, pack, 'all');
      const recWeapons = recommendNextWeapons(data, pack, true, 4);
      const stats = computeCollectionStats(data, pack);

      // 1. First-Launch 10-Second Registration Ticket
      const ticketHtml = !prof.onboardingDone ? `
        <section class="onboarding-ticket" aria-label="初回ハンターセットアップ">
          <div class="ticket-head">
            <div class="ticket-brand">${ic('ic-guild-crest', 20)} ギルド調査隊 登録票</div>
            <button type="button" class="icon-btn" data-hub="skip-ticket" style="font-size:12px;padding:0 8px;color:var(--text-muted);">スキップ</button>
          </div>
          <div class="ticket-step">
            <div class="ticket-label">1. 現在のストーリー進行度（作れる武器を自動絞り込み）</div>
            <div class="stage-grid">
              ${STAGE_PRESETS.map((p) => `
                <button type="button" class="choice-btn" data-hub="pick-stage" data-stage="${p.id}" aria-pressed="${draftStage === p.id}">${esc(p.label)}</button>
              `).join('')}
            </div>
          </div>
          <div class="ticket-step">
            <div class="ticket-label">2. マイ武器を2本選ぶ（1回目=①主 / 2回目=②副）</div>
            <div class="wpn-grid-4x4">
              ${(data.meta.weaponTypes || []).map((w) => {
                const pick = draftW1 === w.id ? 'primary' : (draftW2 === w.id ? 'secondary' : '');
                const num = pick === 'primary' ? '①' : (pick === 'secondary' ? '②' : '');
                return `
                  <button type="button" class="wpn-pick" data-hub="pick-wpn" data-wpn="${w.id}" ${pick ? `data-pick="${pick}"` : ''}>
                    ${num ? `<span class="wpn-pick-num">${num}</span>` : ''}
                    ${ic(`ic-wpn-${w.id}`, 18, 'ic-glyph')}
                    <span>${esc(w.short)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
          <div class="ticket-step">
            <div class="ticket-label">3. ハンタータイプ（重ね着・防具表示）</div>
            <div class="theme-row">
              <button type="button" class="choice-btn" data-hub="pick-body" data-body="female" aria-pressed="${prof.hunterBodyType !== 'male'}">♀ 女性</button>
              <button type="button" class="choice-btn" data-hub="pick-body" data-body="male" aria-pressed="${prof.hunterBodyType === 'male'}">♂ 男性</button>
            </div>
          </div>
          <div class="ticket-step">
            <div class="ticket-label">4. テーマ</div>
            <div class="theme-row">
              <button type="button" class="choice-btn" data-hub="pick-theme" data-theme="dark" aria-pressed="${store.state.settings.theme === 'dark'}">${ic('ic-moon', 16)} 黒曜ダーク</button>
              <button type="button" class="choice-btn" data-hub="pick-theme" data-theme="light" aria-pressed="${store.state.settings.theme === 'light'}">${ic('ic-sun', 16)} 石紙ライト</button>
            </div>
          </div>
          <button type="button" class="btn-primary btn-full" data-hub="finish-ticket" style="min-height:48px;">狩りを始める</button>
        </section>
      ` : '';

      // 2. Compact 48px 1-row Hunter Bar + Inline Profile Editor
      const stageShort = (curStageObj?.label || 'Ch.1').split(' ')[0];
      const nextStageIdx = stages.findIndex((s) => s.id === prof.currentStage) + 1;
      const nextStage = nextStageIdx > 0 && nextStageIdx < stages.length ? stages[nextStageIdx] : null;

      const profileEditorHtml = profileOpen ? `
        <div class="profile-editor">
          <div style="display:grid;grid-template-columns:100px 1fr;gap:8px;">
            <label>
              <span class="muted" style="font-size:12px;">ハンターランク</span>
              <input type="number" min="1" max="999" class="field-input tnum" id="hub-hr-input" value="${esc(prof.hr)}">
            </label>
            <label>
              <span class="muted" style="font-size:12px;">現在ステージ（作れる武器を自動絞込）</span>
              <select class="field-select" id="hub-stage-select">
                ${stages.map((s) => `<option value="${s.id}" ${s.id === prof.currentStage ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>
              <span class="muted" style="font-size:12px;">① メイン武器</span>
              <select class="field-select" id="hub-w1-select">
                ${data.meta.weaponTypes.map((w) => `<option value="${w.id}" ${w.id === prof.primaryWeapon ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
              </select>
            </label>
            <label>
              <span class="muted" style="font-size:12px;">② サブ武器</span>
              <select class="field-select" id="hub-w2-select">
                ${data.meta.weaponTypes.map((w) => `<option value="${w.id}" ${w.id === prof.secondaryWeapon ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="muted" style="font-size:12px;">ハンタータイプ</span>
            <div class="seg-group">
              <button type="button" class="seg-btn" data-hub="pick-body" data-body="female" aria-pressed="${prof.hunterBodyType !== 'male'}">♀ 女性</button>
              <button type="button" class="seg-btn" data-hub="pick-body" data-body="male" aria-pressed="${prof.hunterBodyType === 'male'}">♂ 男性</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${nextStage ? `<button type="button" class="btn-primary" data-hub="advance-stage" data-next="${nextStage.id}">次へ進める（${esc(nextStage.label.split(' ')[0])}） →</button>` : ''}
            <button type="button" class="btn-outline" data-hub="close-profile">閉じる</button>
          </div>
        </div>
      ` : '';

      // 3. Section 1: Next Weapons to Craft (auto-filtered by story stage, ZERO monster hiding)
      const recWeaponsHtml = recWeapons.length ? `
        <div class="list-stack">
          ${recWeapons.map(({ weapon: w, reason, isDirectUpgrade, summary }) => {
            const wl = pack.equipment.wishlist[w.id]?.priority || null;
            const monHtml = summary.monsters.length
              ? summary.monsters.map((m) => {
                  const pTxt = m.parts.length ? `（${esc(m.parts.join('・'))}）` : '';
                  return `<button type="button" class="mon-link-pill" data-hub="go-mon" data-mon="${esc(m.id)}">${esc(m.name)}${pTxt}</button>`;
                }).join('')
              : '<span class="pill">採取・鉱石のみ</span>';

            const matTxt = summary.materials.map((m) => `${esc(m.name)}×${m.qty}`).join('・');

            return `
              <div class="list-row">
                <div class="weapon-row">
                  <div class="weapon-main-row">
                    <div class="weapon-top">
                      <div style="min-width:0;flex:1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        ${ic(`ic-wpn-${w.weaponType}`, 18, 'ic-glyph')}
                        <strong class="weapon-name">${esc(w.name)}</strong>
                        <span class="pill tnum">R${w.rarity}</span>
                        <span class="pill ${isDirectUpgrade ? 'pill-owned' : ''}">${esc(reason)}</span>
                      </div>
                      <div class="weapon-actions">
                        <button type="button" class="chip-state sq-btn" data-hub="wpn-wl" data-id="${esc(w.id)}" data-state="${wl ? 'now' : 'none'}" aria-label="目標にする">★</button>
                        <button type="button" class="chip-state sq-btn" data-hub="wpn-own" data-id="${esc(w.id)}" data-state="none" aria-label="所持済にする">✓</button>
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
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="empty-state" style="padding:16px 8px;">
          <p>${esc(stageShort)}までで作れるマイ武器候補はすべて所有済です！ストーリーを進めるか、他武器種をチェックできます。</p>
          <button type="button" class="btn-primary" data-hub="go-equip">武器一覧を見る</button>
        </div>
      `;

      // 4. Section 2: Recommended Hunting Grounds (auto-generated from checked ★ weapons)
      const stageShortById = (id) => stages.find((s) => s.id === id)?.label?.split(' ')[0] || id;
      const groundsHtml = reqs.recommendedHuntingGrounds.length ? `
        <div class="list-stack">
          ${reqs.recommendedHuntingGrounds.slice(0, 3).map((g, idx) => {
            const q = g.quest;
            const catLbl = QUEST_CAT_LABELS[q.category] || q.category;
            return `
              <article class="hunt-plan-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                    <span class="pill ${idx === 0 ? 'pill-inv' : ''}">${idx === 0 ? '★ おすすめ狩場 #1' : `おすすめ #${idx + 1}`}</span>
                    <span class="pill">${esc(catLbl)} ${esc(q.stars || '')}</span>
                    <span class="pill">${esc(g.fieldName)}</span>
                    ${!g.unlocked ? `<span class="pill">解放: ${esc(stageShortById(q.unlockStage))}</span>` : ''}
                  </div>
                  <button type="button" class="chip-state" style="min-height:32px;padding:0 10px;font-size:12px;white-space:nowrap;flex-shrink:0;" data-hub="toggle-quest" data-qid="${esc(q.id)}" data-state="${g.completed ? 'owned' : 'none'}">
                    ${g.completed ? '✓ クリア済' : 'クリア記録'}
                  </button>
                </div>
                <strong style="font-size:15px;">${esc(q.title)}</strong>
                ${g.monsters.length ? `
                  <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
                    <span class="muted" style="font-size:12px;font-weight:700;">倒すボス:</span>
                    ${g.monsters.map((mon) => {
                      const topWeak = Object.entries(mon.weaknesses || {}).filter(([, v]) => v >= 3).slice(0, 2);
                      return `<button type="button" class="mon-link-pill" data-hub="go-mon" data-mon="${esc(mon.id)}">
                        ${esc(mon.name)} ${topWeak.map(([el]) => `${elemIcon(el, 13)}◎`).join('')} →
                      </button>`;
                    }).join('')}
                  </div>
                ` : ''}
                ${g.partsToBreak.length ? `
                  <div class="part-break-strip" style="margin-bottom:0;">
                    ${ic('ic-target', 14)} 狙う部位: ${esc(g.partsToBreak.join(' / '))}
                  </div>
                ` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;">
                  <span class="muted" style="font-weight:700;">取れる必要素材:</span>
                  ${g.matchedMaterials.map((m) => `<span class="pill pill-alert tnum">${esc(m.name)} ×${m.needed}</span>`).join('')}
                </div>
                ${q.note ? `<div class="muted" style="font-size:12px;">${esc(q.note)}</div>` : ''}
              </article>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="empty-state" style="padding:14px 8px;">
          <p>上の「おすすめ武器」または「武器一覧」で作りたい武器に <strong>★</strong> を入れると、おすすめの狩場（クエスト・フィールド・倒すボス・取れる素材）がここに自動で表示されます。</p>
        </div>
      `;

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">ハンターハブ</h1>
          <div class="page-head-actions">
            <span class="pill tnum">HR ${esc(prof.hr)} · ${esc(stageShort)}</span>
          </div>
        </div>
        ${ticketHtml}
        <button type="button" class="hunter-bar" data-hub="toggle-profile" aria-expanded="${profileOpen}">
          <span class="hunter-bar-left tnum">
            <span>HR ${esc(prof.hr)}</span>
            <span class="muted">·</span>
            <span>${esc(stageShort)}</span>
            <span class="muted">｜</span>
            ${ic(`ic-wpn-${prof.primaryWeapon}`, 18, 'ic-glyph')}
            ${ic(`ic-wpn-${prof.secondaryWeapon}`, 18, 'ic-glyph')}
          </span>
          <span class="hunter-bar-right tnum">
            <span>${stats.progPct}%</span>
            ${ic('ic-chevron', 16)}
          </span>
        </button>
        ${profileEditorHtml}

        <div class="sec-head">
          <h2 class="sec-title">これから作るべきおすすめ武器（${esc(stageShort)}まで）</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="go-equip">武器一覧へ →</button>
        </div>
        ${recWeaponsHtml}

        <div class="sec-head">
          <h2 class="sec-title">おすすめの狩場（★目標から自動提案）</h2>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-outline btn-sm" data-hub="go-quests">全クエスト →</button>
            <button type="button" class="btn-outline btn-sm" data-hub="open-mats">一覧 (${reqs.totalHuntingGrounds})</button>
          </div>
        </div>
        ${groundsHtml}

        <div class="sec-head">
          <h2 class="sec-title">進捗・コレクションサマリ</h2>
          ${stats.eqPct === 100 ? '<span class="guild-complete-stamp">✓ 100%</span>' : ''}
        </div>
        <div class="kpi-strip">
          <div>
            <div class="kpi-val tnum">${stats.progPct}%</div>
            <div class="kpi-lbl tnum">クエ＆進捗 (${stats.progDone}/${stats.progTotal})</div>
            <div class="hairline-bar"><span style="width:${stats.progPct}%"></span></div>
          </div>
          <div>
            <div class="kpi-val tnum">${stats.eqPct}%</div>
            <div class="kpi-lbl tnum">装備収集 (${stats.eqOwned}/${stats.eqTotal})</div>
            <div class="hairline-bar"><span style="width:${stats.eqPct}%"></span></div>
          </div>
          <div>
            <div class="kpi-val tnum">${reqs.totalHuntingGrounds}件</div>
            <div class="kpi-lbl tnum">おすすめ狩場（目標 ${reqs.totalTargets}件）</div>
            <div class="hairline-bar"><span style="width:${Math.min(100, reqs.totalTargets * 20)}%"></span></div>
          </div>
        </div>
      `;
    };

    render();
    store.subscribe(render, signal);

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-hub]');
      if (!btn) return;
      const act = btn.dataset.hub;
      if (act === 'pick-stage') {
        draftStage = btn.dataset.stage;
        render();
      } else if (act === 'pick-wpn') {
        const w = btn.dataset.wpn;
        if (draftW1 === w) { draftW1 = draftW2; draftW2 = w; }
        else if (draftW2 === w) { /* keep */ }
        else { draftW2 = draftW1; draftW1 = w; }
        render();
      } else if (act === 'pick-body') {
        store.mutate((_, p) => { p.profile.hunterBodyType = btn.dataset.body; });
      } else if (act === 'pick-theme') {
        store.mutate((s) => { s.settings.theme = btn.dataset.theme; });
      } else if (act === 'finish-ticket' || act === 'skip-ticket') {
        store.mutate((_, p) => {
          if (act === 'finish-ticket') {
            p.profile.currentStage = draftStage;
            p.profile.primaryWeapon = draftW1;
            p.profile.secondaryWeapon = draftW2;
          }
          p.profile.onboardingDone = true;
        });
      } else if (act === 'toggle-profile') {
        profileOpen = !profileOpen;
        render();
      } else if (act === 'close-profile') {
        profileOpen = false;
        render();
      } else if (act === 'advance-stage') {
        store.mutate((_, p) => { p.profile.currentStage = btn.dataset.next; });
        ctx.toast.showSimple('進行ステージを更新しました');
      } else if (act === 'wpn-wl') {
        cycleWishlistItem(ctx, btn.dataset.id, { mode: 'toggleNow' });
      } else if (act === 'wpn-own') {
        markEquipmentOwned(ctx, btn.dataset.id, { kind: 'weapon' });
      } else if (act === 'toggle-quest') {
        const qid = btn.dataset.qid;
        store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          if (set.has(qid)) set.delete(qid); else set.add(qid);
          p.progress.completedIds = [...set];
        });
      } else if (act === 'go-equip') {
        router.navigate('equipment', { query: { cat: 'weapons' } });
      } else if (act === 'go-quests') {
        router.navigate('progress', { query: { tab: 'quests' } });
      } else if (act === 'go-mon') {
        router.navigate('monsters', { param: btn.dataset.mon });
      } else if (act === 'open-mats') {
        ctx.openMaterials();
      }
    }, { signal });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'hub-hr-input') {
        store.mutate((_, p) => { p.profile.hr = Math.max(1, Math.min(999, Number(e.target.value) || 1)); });
      } else if (e.target.id === 'hub-stage-select') {
        store.mutate((_, p) => { p.profile.currentStage = e.target.value; });
      } else if (e.target.id === 'hub-w1-select') {
        store.mutate((_, p) => { p.profile.primaryWeapon = e.target.value; });
      } else if (e.target.id === 'hub-w2-select') {
        store.mutate((_, p) => { p.profile.secondaryWeapon = e.target.value; });
      }
    }, { signal });
  }
};
