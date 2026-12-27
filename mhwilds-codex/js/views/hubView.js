/**
 * js/views/hubView.js — Action-First Hunter Hub + 10-Second Guild Registration Ticket
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import {
  aggregateRequirements,
  recommendLargeMonsters,
  computeCollectionStats,
  isStageUnlocked
} from '../calculator.js';
import { consumeAndOwnEquipment } from '../components/actions.js';

const STAGE_PRESETS = [
  { id: 'ch1', label: '下位 Ch.1から', spoiler: true },
  { id: 'ch4', label: '上位 Ch.4から', spoiler: true },
  { id: 'hr_end', label: 'HR解放〜歴戦', spoiler: true },
  { id: 'tu4', label: '全開放（制限なし）', spoiler: false }
];

export const hubView = {
  id: 'hub',
  label: 'ホーム',
  icon: 'ic-home',
  order: 1,

  mount(container, ctx) {
    const { store, data, signal, router } = ctx;
    let profileOpen = false;
    let draftStage = store.pack.profile.currentStage || 'ch1';
    let draftSpoiler = store.state.settings.spoilerFilterEnabled;
    let draftW1 = store.pack.profile.primaryWeapon || 'great_sword';
    let draftW2 = store.pack.profile.secondaryWeapon || 'bow';

    const render = () => {
      const pack = store.pack;
      const prof = pack.profile;
      const stages = data.meta.stages || [];
      const curStageObj = stages.find((s) => s.id === prof.currentStage) || stages[0];
      const reqs = aggregateRequirements(data, pack, 'now');
      const rec = recommendLargeMonsters(data, reqs);
      const stats = computeCollectionStats(data, pack);
      const spoilerOn = store.state.settings.spoilerFilterEnabled;

      // 1. First-Launch 10-Second Registration Ticket (inline, non-modal)
      const ticketHtml = !prof.onboardingDone ? `
        <section class="onboarding-ticket" aria-label="初回ハンターセットアップ">
          <div class="ticket-head">
            <div class="ticket-brand">${ic('ic-guild-crest', 20)} ギルド調査隊 登録票</div>
            <button type="button" class="icon-btn" data-hub="skip-ticket" style="font-size:12px;padding:0 8px;color:var(--text-muted);">スキップ</button>
          </div>
          <div class="ticket-step">
            <div class="ticket-label">1. 現在の進行度（ネタバレ防止と連動）</div>
            <div class="stage-grid">
              ${STAGE_PRESETS.map((p) => `
                <button type="button" class="choice-btn" data-hub="pick-stage" data-stage="${p.id}" data-spoiler="${p.spoiler}" aria-pressed="${draftStage === p.id && draftSpoiler === p.spoiler}">${esc(p.label)}</button>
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
            <div class="ticket-label">3. テーマ</div>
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
              <span class="muted" style="font-size:12px;">現在ステージ（11段階）</span>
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
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${nextStage ? `<button type="button" class="btn-primary" data-hub="advance-stage" data-next="${nextStage.id}">次へ進める（${esc(nextStage.label.split(' ')[0])}） →</button>` : ''}
            <button type="button" class="btn-outline" data-hub="close-profile">閉じる</button>
          </div>
        </div>
      ` : '';

      // 3. Action-First Section 1: Craftable & Almost Ready
      const actionItemsHtml = (reqs.craftable.length || reqs.almostReady.length) ? `
        <div class="list-stack">
          ${reqs.craftable.map((c) => `
            <div class="list-row" style="padding:10px 0;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div>
                <strong>${esc(c.name)}</strong>
                <span class="pill-seal" style="margin-left:6px;">作成可能！</span>
              </div>
              <button type="button" class="btn-primary" data-hub="craft" data-id="${esc(c.id)}" data-kind="${esc(c.kind)}" ${c.targetLv ? `data-lv="${c.targetLv}"` : ''}>
                ${ic('ic-check', 16)} 生産済にする
              </button>
            </div>
          `).join('')}
          ${reqs.almostReady.slice(0, 3).map((a) => `
            <div class="list-row" style="padding:10px 0;display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div>
                <strong>${esc(a.name)}</strong>
                <div class="muted" style="font-size:12px;">完成間近の目標装備</div>
              </div>
              <strong class="tnum">あと ${a.missingUnits}</strong>
            </div>
          `).join('')}
        </div>
      ` : (Object.keys(pack.equipment.wishlist).length > 0 || reqs.totalShortage > 0 ? `
        <div class="empty-state" style="padding:14px 8px;">
          <p class="tnum">現在の目標（残り不足 ${reqs.totalShortage} 件）の素材を収集中です。下の推奨モンスターまたは素材一覧から進められます。</p>
          <button type="button" class="btn-outline" data-hub="open-mats">必要素材トラッカーを開く</button>
        </div>
      ` : `
        <div class="empty-state" style="padding:18px 8px;">
          <p>まだ「★今作る」目標装備がありません。作りたい装備を選ぶと、狩るべきモンスターと必要部位破壊が自動で表示されます。</p>
          <button type="button" class="btn-primary" data-hub="go-equip">装備一覧から ★今作る を選ぶ</button>
        </div>
      `);

      // 4. Action-First Section 2: Next Large Monsters to Hunt (Top 3)
      const nextMonHtml = rec.monsters.length ? `
        <div class="monster-grid">
          ${rec.monsters.slice(0, 3).map((r) => {
            const mon = r.monster;
            const unlocked = isStageUnlocked(data, mon.unlockStage, prof.currentStage, spoilerOn);
            if (!unlocked) {
              return `<div class="spoiler-seal"><span>${ic('ic-lock', 16)} ？？？（未到達モンスターの素材）</span></div>`;
            }
            const topWeak = Object.entries(mon.weaknesses || {})
              .filter(([, v]) => v >= 2)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2);
            return `
              <article class="monster-card">
                ${r.parts.length ? `<div class="part-break-strip">${ic('ic-target', 14)} 要: ${esc(r.parts.join(' / '))}</div>` : ''}
                <button type="button" class="monster-card-btn" data-hub="go-mon" data-mon="${esc(mon.id)}">
                  <div class="specimen-plate">
                    ${ic(mon.speciesIcon || 'ic-sp-flying', 32, 'ic-glyph')}
                    ${mon.image ? `<img src="${esc(mon.image)}" width="56" height="56" loading="lazy" decoding="async" alt="" onerror="this.hidden=true">` : ''}
                  </div>
                  <div class="monster-info">
                    <div class="monster-name-row">
                      <span class="monster-name">${esc(mon.name)}</span>
                      <span class="pill tnum">不足 ${r.materials.length}種</span>
                    </div>
                    <div class="weak-row">
                      <span class="muted">弱点</span>
                      ${topWeak.map(([el, v]) => `<span>${elemIcon(el, 14)}${v >= 3 ? '◎' : '○'}</span>`).join('')}
                    </div>
                    <div class="muted" style="font-size:12px;">
                      ${r.materials.slice(0, 2).map((m) => `${esc(m.master?.name)} あと${m.shortage}`).join(' / ')}
                    </div>
                  </div>
                </button>
              </article>
            `;
          }).join('')}
        </div>
        ${rec.gatheringNeeds.length ? `
          <div class="muted tnum" style="font-size:12px;padding-top:8px;">
            採取・小型素材メモ：${rec.gatheringNeeds.map((g) => `${esc(g.master?.name)} あと${g.shortage}`).join(' / ')}
          </div>
        ` : ''}
      ` : '';

      container.innerHTML = `
        <h1 class="sr-only">ハンターハブ</h1>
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
          <h2 class="sec-title">今すぐ作成可能・完成間近</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="open-mats">素材一覧 (${reqs.totalShortage})</button>
        </div>
        ${actionItemsHtml}

        ${rec.monsters.length ? `
          <div class="sec-head">
            <h2 class="sec-title">次に狩るべき大型モンスター</h2>
            <button type="button" class="btn-outline btn-sm" data-hub="go-monsters">図鑑へ →</button>
          </div>
          ${nextMonHtml}
        ` : ''}

        <div class="sec-head">
          <h2 class="sec-title">進捗・コレクションサマリ</h2>
          ${stats.eqPct === 100 ? '<span class="guild-complete-stamp">✓ 100%</span>' : ''}
        </div>
        <div class="kpi-strip">
          <div>
            <div class="kpi-val tnum">${stats.progPct}%</div>
            <div class="kpi-lbl tnum">攻略進捗 (${stats.progDone}/${stats.progTotal})</div>
            <div class="hairline-bar"><span style="width:${stats.progPct}%"></span></div>
          </div>
          <div>
            <div class="kpi-val tnum">${stats.eqPct}%</div>
            <div class="kpi-lbl tnum">装備収集 (${stats.eqOwned}/${stats.eqTotal})</div>
            <div class="hairline-bar"><span style="width:${stats.eqPct}%"></span></div>
          </div>
          <div>
            <div class="kpi-val tnum">${Object.keys(pack.equipment.wishlist).length}</div>
            <div class="kpi-lbl">目標装備数</div>
            <div class="hairline-bar"><span style="width:${Math.min(100, reqs.craftableCount * 33)}%"></span></div>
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
        draftSpoiler = btn.dataset.spoiler === 'true';
        render();
      } else if (act === 'pick-wpn') {
        const w = btn.dataset.wpn;
        if (draftW1 === w) { draftW1 = draftW2; draftW2 = w; }
        else if (draftW2 === w) { /* keep */ }
        else { draftW2 = draftW1; draftW1 = w; }
        render();
      } else if (act === 'pick-theme') {
        store.mutate((s) => { s.settings.theme = btn.dataset.theme; });
      } else if (act === 'finish-ticket' || act === 'skip-ticket') {
        store.mutate((s, p) => {
          if (act === 'finish-ticket') {
            p.profile.currentStage = draftStage;
            s.settings.spoilerFilterEnabled = draftSpoiler;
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
      } else if (act === 'craft') {
        consumeAndOwnEquipment(ctx, btn.dataset.id, {
          kind: btn.dataset.kind,
          targetLv: btn.dataset.lv ? Number(btn.dataset.lv) : null
        });
      } else if (act === 'go-equip') {
        router.navigate('equipment');
      } else if (act === 'go-monsters') {
        router.navigate('monsters');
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
