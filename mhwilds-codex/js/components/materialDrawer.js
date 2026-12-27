/**
 * js/components/materialDrawer.js — Recommended Hunting Grounds (おすすめの狩場) Panel & Mobile <dialog>
 * Automatically maps checked ★ target weapons/equipment to ranked Quests & Fields,
 * showing target boss(es), weak elements, breakable parts, and obtainable required materials.
 */

import { esc, ic, elemIcon } from '../utils/dom.js';
import { aggregateRequirements } from '../calculator.js';
import { markEquipmentOwned, setWeaponCraftMode } from './actions.js';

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

export class MaterialPanelController {
  constructor(ctx) {
    this.ctx = ctx;
    this.scope = 'now'; // 'now' | 'all'
    this.rightEl = document.getElementById('right-panel');
    this.dialogEl = document.getElementById('material-dialog');

    this._bindEvents(this.rightEl, false);
    this._bindEvents(this.dialogEl, true);
  }

  openDrawer() {
    this.render();
    if (!this.dialogEl.open) this.dialogEl.showModal();
  }

  closeDrawer() {
    if (this.dialogEl.open) this.dialogEl.close();
  }

  _bindEvents(root, isDialog) {
    root.addEventListener('click', (e) => {
      if (isDialog && e.target === root) {
        this.closeDrawer();
        return;
      }
      const btn = e.target.closest('button[data-mat-act]');
      if (!btn) return;
      const act = btn.dataset.matAct;

      if (act === 'close') { this.closeDrawer(); return; }
      if (act === 'scope') {
        this.scope = btn.dataset.scope;
        this.render();
        return;
      }
      if (act === 'own') {
        markEquipmentOwned(this.ctx, btn.dataset.id, {
          kind: btn.dataset.kind,
          targetLv: btn.dataset.lv ? Number(btn.dataset.lv) : null
        });
        return;
      }
      if (act === 'toggle-quest') {
        const qid = btn.dataset.qid;
        this.ctx.store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          if (set.has(qid)) set.delete(qid); else set.add(qid);
          p.progress.completedIds = [...set];
        });
        return;
      }
      if (act === 'craft-mode') {
        setWeaponCraftMode(this.ctx, btn.dataset.wpn, btn.dataset.mode);
        return;
      }
      if (act === 'go-monster') {
        if (isDialog) this.closeDrawer();
        this.ctx.router.navigate('monsters', { param: btn.dataset.mon });
        return;
      }
      if (act === 'go-quests') {
        if (isDialog) this.closeDrawer();
        this.ctx.router.navigate('progress');
        return;
      }
      if (act === 'go-equipment') {
        if (isDialog) this.closeDrawer();
        this.ctx.router.navigate('equipment', { query: { cat: 'weapons' } });
        return;
      }
    });
  }

  render() {
    const { data, store } = this.ctx;
    const reqs = aggregateRequirements(data, store.pack, this.scope);

    const updateBadge = (el) => {
      if (!el) return;
      const count = reqs.totalHuntingGrounds > 0 ? reqs.totalHuntingGrounds : reqs.totalTargets;
      el.hidden = count <= 0;
      el.textContent = String(count);
      el.classList.remove('is-craftable');
    };
    updateBadge(document.getElementById('bottom-mat-badge'));
    updateBadge(document.getElementById('tablet-mat-badge'));

    if (this.rightEl) this.rightEl.innerHTML = this._buildHtml(reqs, false);
    if (this.dialogEl) this.dialogEl.innerHTML = this._buildHtml(reqs, true);
  }

  _buildHtml(reqs, isDialog) {
    const { data } = this.ctx;
    const stageShort = (id) => (data.meta?.stages || []).find((s) => s.id === id)?.label?.split(' ')[0] || id;

    const head = `
      <div class="mat-panel-head">
        <strong>おすすめの狩場</strong>
        <div style="display:flex;align-items:center;gap:6px;">
          <div class="seg-group" role="group" aria-label="集計範囲">
            <button type="button" class="seg-btn" data-mat-act="scope" data-scope="now" aria-pressed="${this.scope === 'now'}">今作る</button>
            <button type="button" class="seg-btn" data-mat-act="scope" data-scope="all" aria-pressed="${this.scope === 'all'}">全目標</button>
          </div>
          ${isDialog ? `<button type="button" class="icon-btn" data-mat-act="close" aria-label="閉じる">${ic('ic-x', 20)}</button>` : ''}
        </div>
      </div>
    `;

    if (reqs.totalTargets === 0) {
      return `${head}
        <div class="mat-panel-body">
          <div class="empty-state">
            ${ic('ic-guild-crest', 32, 'ic-glyph')}
            <p>作りたい武器に ★ チェックを入れると、必要素材をまとめて集められる「おすすめの狩場（クエスト＆フィールド）」が自動で表示されます。</p>
            <button type="button" class="btn-primary" data-mat-act="go-equipment">武器一覧から ★ を選ぶ</button>
          </div>
        </div>`;
    }

    // Section 1: Ranked Recommended Hunting Grounds (おすすめクエスト＆フィールド)
    const groundsHtml = reqs.recommendedHuntingGrounds.length ? `
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
          <span style="font-size:12px;font-weight:700;color:var(--text-muted);">おすすめの狩場 (${reqs.recommendedHuntingGrounds.length}件)</span>
          <button type="button" class="btn-outline btn-sm" style="min-height:28px;font-size:11px;" data-mat-act="go-quests">全クエスト →</button>
        </div>
        ${reqs.recommendedHuntingGrounds.map((g, idx) => {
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
                <button type="button" class="chip-state" style="min-height:30px;padding:0 8px;font-size:11px;" data-mat-act="toggle-quest" data-qid="${esc(q.id)}" data-state="${g.completed ? 'owned' : 'none'}">
                  ${g.completed ? '✓ クリア' : '未クリア'}
                </button>
              </div>
              <strong style="font-size:13px;line-height:1.35;">${esc(q.title)}</strong>
              ${g.monsters.length ? `
                <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                  ${g.monsters.map((mon) => {
                    const topWeak = Object.entries(mon.weaknesses || {}).filter(([, v]) => v >= 3).slice(0, 1);
                    return `<button type="button" class="mon-link-pill" data-mat-act="go-monster" data-mon="${esc(mon.id)}">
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
              ${q.note ? `<div class="muted" style="font-size:11px;">${esc(q.note)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    // Section 2: Checked Target Equipment (1-tap Own)
    const targetsHtml = reqs.targets.length ? `
      <div>
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:2px;">
          チェック中の目標装備（${reqs.targets.length}件）
        </div>
        ${reqs.targets.map((t) => `
          <div class="hunt-target-row">
            <div style="min-width:0;flex:1;">
              <div style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(t.name)}</div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">
                ${t.ancestors?.length ? '<span class="pill">派生遡及</span>' : (t.craftMode === 'direct' ? '<span class="pill">直接生産</span>' : '')}
                ${t.hasDirectOption ? `
                  <button type="button" class="btn-outline btn-sm" style="min-height:28px;padding:0 8px;font-size:11px;" data-mat-act="craft-mode" data-wpn="${esc(t.id)}" data-mode="${t.craftMode === 'direct' ? 'upgrade' : 'direct'}">
                    ${t.craftMode === 'direct' ? '派生遡及へ' : '直接生産へ'}
                  </button>
                ` : ''}
              </div>
            </div>
            <button type="button" class="btn-primary btn-sm" data-mat-act="own" data-id="${esc(t.id)}" data-kind="${esc(t.kind)}" ${t.targetLv ? `data-lv="${t.targetLv}"` : ''}>
              ${ic('ic-check', 14)} 所有済
            </button>
          </div>
        `).join('')}
      </div>
    ` : '';

    // Section 3: Appraisal / Melding & Artian
    const groupedApp = {};
    for (const a of reqs.appraisals) {
      const k = a.sourceType || 'melding';
      if (!groupedApp[k]) groupedApp[k] = [];
      groupedApp[k].push(a);
    }
    const appHtml = (reqs.appraisals.length || reqs.artianTargets.length) ? `
      <div style="padding-top:4px;">
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">鑑定・マカ錬金（装飾品・アーティア）</div>
        ${Object.entries(groupedApp).map(([k, list]) => `
          <div style="margin-bottom:8px;">
            <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:2px;">${esc(SOURCE_GROUPS[k] || k)}</div>
            ${list.map((d) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
                <span><span class="pill">${d.decoType === 'weapon' ? '武' : '防'}</span> ${esc(d.name)}</span>
                <strong class="tnum">目標 ${d.target} <span class="muted" style="font-size:11px;">(所持${d.owned})</span></strong>
              </div>
            `).join('')}
          </div>
        `).join('')}
        ${reqs.artianTargets.map((a) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
            <span>${ic('ic-artian', 14, 'ic-glyph')} ${esc(a.name)}</span>
            <span class="pill">${a.tier === 'gog' ? '巨戟厳選' : 'アーティア厳選'}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    return `${head}<div class="mat-panel-body">${groundsHtml}${targetsHtml}${appHtml}</div>`;
  }
}
