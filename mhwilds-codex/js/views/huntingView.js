/**
 * js/views/huntingView.js — Recommended Hunting Grounds Tab View (#hunting)
 * Native full-page tab (replaces the old modal drawer) mapping checked ★ target
 * weapons/armors/charms to ranked Quests & Fields, boss weaknesses, breakable
 * parts, and obtainable required materials.
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import { aggregateRequirements } from '../calculator.js';
import { markEquipmentOwned, setWeaponCraftMode } from '../components/actions.js';

const QUEST_CAT_LABELS = {
  free: 'フリー',
  side: 'サイド',
  tempered: '歴戦',
  event: 'イベ・TU',
  gathering: '採集'
};

const SOURCE_GROUPS = {
  ancient_orb_sword: '古びた珠・剣（武器装飾品）',
  ancient_orb_armor: '古びた珠・鎧（防具装飾品）',
  melding: 'マカ錬金（指定生産可）'
};

export const huntingView = {
  id: 'hunting',
  label: 'おすすめの狩場',
  icon: 'ic-target',
  order: 6,

  mount(container, ctx) {
    const { data, store, signal } = ctx;
    let craftableOnly = false;
    const stageShort = (id) => (data.meta?.stages || []).find((s) => s.id === id)?.label?.split(/[\s（(]/)[0] || id;

    const render = () => {
      const reqs = aggregateRequirements(data, store.pack, 'all');
      const curStage = store.pack.profile?.currentStage || 'ch1';
      const curStageShort = stageShort(curStage);
      const stages = data.meta?.stages || [];

      const headerActions = reqs.totalTargets > 0
        ? `
          <span class="pill tnum">目標 ${reqs.totalTargets}件</span>
          <button type="button" class="btn-outline btn-sm" data-hunt="go-quests">全クエスト →</button>
        `
        : `<span class="pill tnum">目標 0件</span>`;

      if (reqs.totalTargets === 0) {
        container.innerHTML = `
          <div class="page-head">
            <h1 class="page-title">おすすめの狩場</h1>
            <div class="page-head-actions">${headerActions}</div>
          </div>
          <div class="empty-state" style="padding:28px 12px;">
            ${ic('ic-guild-crest', 36, 'ic-glyph')}
            <p>作りたい武器・防具に <strong>★ 目標</strong> チェックを入れるか、重ね着をお気に入り登録すると、必要素材をまとめて集められる「おすすめの狩場（クエスト＆フィールド）」がここに自動表示されます。</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
              <button type="button" class="btn-primary" data-hunt="go-equipment">武器・防具から ★ を選ぶ</button>
              <button type="button" class="btn-outline" data-hunt="go-layered">重ね着カタログを見る</button>
            </div>
          </div>
        `;
        return;
      }

      const allGrounds = reqs.recommendedHuntingGrounds || [];
      const visibleGrounds = craftableOnly ? allGrounds.filter((g) => g.unlocked) : allGrounds;
      const hiddenCount = allGrounds.length - visibleGrounds.length;

      const filterBarHtml = `
        <div class="quick-row">
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-hunt="toggle-craftable" aria-pressed="${craftableOnly}">
              ${craftableOnly ? `✓ ${esc(curStageShort)}で行ける狩場のみ` : `今行ける狩場のみ (${esc(curStageShort)})`}
            </button>
            <select class="quick-stage-select" id="hunt-stage-select" aria-label="進行度ステージ切替">
              ${stages.map((s) => `<option value="${esc(s.id)}" ${s.id === curStage ? 'selected' : ''}>進行:${esc(stageShort(s.id))}</option>`).join('')}
            </select>
          </div>
        </div>
      `;

      // Section 1: Ranked Recommended Hunting Grounds
      const groundsHtml = allGrounds.length ? `
        <section>
          <div class="sec-head" style="padding-top:4px;">
            <h2 class="sec-title">優先クエスト＆フィールド（${visibleGrounds.length}件${hiddenCount > 0 ? ` / 全${allGrounds.length}件` : ''}）</h2>
          </div>
          ${visibleGrounds.length ? `
            <div class="hunt-plan-list">
              ${visibleGrounds.map((g, idx) => {
                const q = g.quest;
                const catLbl = QUEST_CAT_LABELS[q.category] || q.category;
                return `
                  <div class="hunt-plan-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                        <span class="pill ${idx === 0 ? 'pill-inv' : ''}">${idx === 0 ? '★ 最優先' : `#${idx + 1}`}</span>
                        <span class="pill">${esc(catLbl)} ${esc(q.stars || '')}</span>
                        <span class="pill">${esc(g.fieldName)}</span>
                        ${!g.unlocked ? `<span class="pill">要${esc(stageShort(q.unlockStage))}</span>` : ''}
                      </div>
                      <button type="button" class="chip-state" style="min-height:30px;padding:0 10px;font-size:11px;white-space:nowrap;flex-shrink:0;" data-hunt="toggle-quest" data-qid="${esc(q.id)}" data-state="${g.completed ? 'owned' : 'none'}">
                        ${g.completed ? '✓ クリア' : '未クリア'}
                      </button>
                    </div>
                    <strong style="font-size:14px;line-height:1.35;">${esc(q.title)}</strong>
                    ${g.monsters.length ? `
                      <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                        ${g.monsters.map((mon) => {
                          const topWeak = Object.entries(mon.weaknesses || {}).filter(([, v]) => v >= 3).slice(0, 1);
                          return `<button type="button" class="mon-link-pill" data-hunt="go-monster" data-mon="${esc(mon.id)}">
                            ${esc(mon.name)}${topWeak.map(([el]) => `${elemIcon(el, 12)}◎`).join('')} →
                          </button>`;
                        }).join('')}
                      </div>
                    ` : ''}
                    ${g.partsToBreak.length ? `
                      <div class="part-break-strip" style="margin-bottom:0;">
                        ${ic('ic-target', 14)} 狙う部位: ${esc(g.partsToBreak.join(' / '))}
                      </div>
                    ` : ''}
                    <div class="hunt-plan-mats">
                      ${g.matchedMaterials.map((m) => `
                        <div class="hunt-plan-mat-row">
                          <span>${esc(m.name)}${m.part ? ` <span class="muted">(${esc(m.part)})</span>` : ''}</span>
                          <strong class="tnum">×${m.needed}</strong>
                        </div>
                      `).join('')}
                    </div>
                    ${q.note ? `<div class="muted" style="font-size:12px;">${esc(q.note)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="empty-state" style="padding:18px 10px;">
              <p>${esc(curStageShort)}時点で受注できるおすすめ狩場はありません（先のステージで解放される狩場が ${hiddenCount}件 あります）。</p>
              <button type="button" class="btn-outline btn-sm" data-hunt="show-all">全ステージの狩場を表示</button>
            </div>
          `}
        </section>
      ` : '';

      // Section 2: Checked Target Equipment (1-tap Own)
      const targetsHtml = reqs.targets.length ? `
        <section>
          <div class="sec-head">
            <h2 class="sec-title">チェック中の目標装備（${reqs.targets.length}件）</h2>
            <button type="button" class="btn-outline btn-sm" data-hunt="go-equipment">装備一覧 →</button>
          </div>
          <div class="list-stack">
            ${reqs.targets.map((t) => `
              <div class="hunt-target-row">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(t.name)}</div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">
                    ${t.ancestors?.length ? '<span class="pill">派生遡及</span>' : (t.craftMode === 'direct' ? '<span class="pill">直接生産</span>' : '')}
                    ${t.hasDirectOption ? `
                      <button type="button" class="btn-outline btn-sm" style="min-height:28px;padding:0 8px;font-size:11px;" data-hunt="craft-mode" data-wpn="${esc(t.id)}" data-mode="${t.craftMode === 'direct' ? 'upgrade' : 'direct'}">
                        ${t.craftMode === 'direct' ? '派生遡及へ' : '直接生産へ'}
                      </button>
                    ` : ''}
                  </div>
                </div>
                <button type="button" class="btn-primary btn-sm" data-hunt="own" data-id="${esc(t.id)}" data-kind="${esc(t.kind)}" ${t.targetLv ? `data-lv="${t.targetLv}"` : ''}>
                  ${ic('ic-check', 14)} 所有済
                </button>
              </div>
            `).join('')}
          </div>
        </section>
      ` : '';

      // Section 3: Appraisal / Melding & Artian
      const groupedApp = {};
      for (const a of reqs.appraisals) {
        const k = a.sourceType || 'melding';
        if (!groupedApp[k]) groupedApp[k] = [];
        groupedApp[k].push(a);
      }
      const appHtml = (reqs.appraisals.length || reqs.artianTargets.length) ? `
        <section>
          <div class="sec-head">
            <h2 class="sec-title">鑑定・マカ錬金（装飾品・アーティア）</h2>
          </div>
          ${Object.entries(groupedApp).map(([k, list]) => `
            <div style="margin-bottom:8px;">
              <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">${esc(SOURCE_GROUPS[k] || k)}</div>
              ${list.map((d) => `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
                  <span><span class="pill">${d.decoType === 'weapon' ? '武' : '防'}</span> ${esc(d.name)}</span>
                  <strong class="tnum">目標 ${d.target} <span class="muted" style="font-size:11px;">(所持${d.owned})</span></strong>
                </div>
              `).join('')}
            </div>
          `).join('')}
          ${reqs.artianTargets.map((a) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
              <span>${ic('ic-artian', 14, 'ic-glyph')} ${esc(a.name)}</span>
              <span class="pill">${a.tier === 'gog' ? '巨戟厳選（ゴグマジオス）' : 'アーティア厳選（歴戦★7〜8）'}</span>
            </div>
          `).join('')}
        </section>
      ` : '';

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">おすすめの狩場</h1>
          <div class="page-head-actions">${headerActions}</div>
        </div>
        ${filterBarHtml}
        ${groundsHtml}
        ${targetsHtml}
        ${appHtml}
      `;
    };

    render();
    store.subscribe(render, signal);

    container.addEventListener('change', (e) => {
      if (e.target.id === 'hunt-stage-select') {
        const st = e.target.value;
        store.mutate((_, p) => { p.profile.currentStage = st; });
        ctx.toast.showSimple(`進行度を ${stageShort(st)} に更新しました`);
      }
    }, { signal });

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-hunt]');
      if (!btn) return;
      const act = btn.dataset.hunt;

      if (act === 'toggle-craftable') { craftableOnly = !craftableOnly; render(); return; }
      if (act === 'show-all') { craftableOnly = false; render(); return; }
      if (act === 'own') {
        markEquipmentOwned(ctx, btn.dataset.id, {
          kind: btn.dataset.kind,
          targetLv: btn.dataset.lv ? Number(btn.dataset.lv) : null
        });
        return;
      }
      if (act === 'toggle-quest') {
        const qid = btn.dataset.qid;
        store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          if (set.has(qid)) set.delete(qid); else set.add(qid);
          p.progress.completedIds = [...set];
        });
        return;
      }
      if (act === 'craft-mode') {
        setWeaponCraftMode(ctx, btn.dataset.wpn, btn.dataset.mode);
        return;
      }
      if (act === 'go-monster') {
        ctx.router.navigate('monsters', { param: btn.dataset.mon });
        return;
      }
      if (act === 'go-quests') {
        ctx.router.navigate('progress', { query: { tab: 'quests' } });
        return;
      }
      if (act === 'go-equipment') {
        ctx.router.navigate('equipment', { query: { cat: 'weapons' } });
        return;
      }
      if (act === 'go-layered') {
        ctx.router.navigate('layered');
        return;
      }
    }, { signal });
  }
};
