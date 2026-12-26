/**
 * js/components/materialDrawer.js — Shared renderer for PC Right 320px Persistent Panel
 * and Mobile <dialog> Bottom Sheet (identical 296px/344px-safe 2-row layout).
 */

import { esc, ic } from '../utils/dom.js';
import { aggregateRequirements, isStageUnlocked } from '../calculator.js';
import { adjustMaterialQty, consumeAndOwnEquipment, setWeaponCraftMode } from './actions.js';

const SOURCE_GROUPS = {
  ancient_orb_sword: '古びた珠・剣（武器装飾品）',
  ancient_orb_armor: '古びた珠・鎧（防具装飾品）',
  melding: 'マカ錬金（指定生産可）'
};

export class MaterialPanelController {
  constructor(ctx) {
    this.ctx = ctx;
    this.scope = 'now'; // 'now' | 'all'
    this.expandedMats = new Set();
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
      if (act === 'craft') {
        consumeAndOwnEquipment(this.ctx, btn.dataset.id, {
          kind: btn.dataset.kind,
          targetLv: btn.dataset.lv ? Number(btn.dataset.lv) : null
        });
        return;
      }
      if (act === 'qty') {
        adjustMaterialQty(this.ctx, btn.dataset.id, Number(btn.dataset.delta));
        return;
      }
      if (act === 'expand') {
        const id = btn.dataset.id;
        if (this.expandedMats.has(id)) this.expandedMats.delete(id);
        else this.expandedMats.add(id);
        this.render();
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
      if (act === 'go-equipment') {
        if (isDialog) this.closeDrawer();
        this.ctx.router.navigate('equipment');
        return;
      }
    });
  }

  render() {
    const { data, store } = this.ctx;
    const reqs = aggregateRequirements(data, store.pack, this.scope);

    // Update mobile bottom-bar & tablet FAB badges (NO red! Primary ink or Deep Jade if craftable)
    const updateBadge = (el) => {
      if (!el) return;
      const count = reqs.craftableCount > 0 ? reqs.craftableCount : reqs.totalShortage;
      el.hidden = count <= 0;
      el.textContent = String(count);
      el.classList.toggle('is-craftable', reqs.craftableCount > 0);
    };
    updateBadge(document.getElementById('bottom-mat-badge'));
    updateBadge(document.getElementById('tablet-mat-badge'));

    const html = this._buildHtml(reqs, false);
    const dialogHtml = this._buildHtml(reqs, true);
    if (this.rightEl) this.rightEl.innerHTML = html;
    if (this.dialogEl.open) this.dialogEl.innerHTML = dialogHtml;
    else this.dialogEl.innerHTML = dialogHtml;
  }

  _buildHtml(reqs, isDialog) {
    const { data, store } = this.ctx;
    const spoilerOn = store.state.settings.spoilerFilterEnabled;
    const curStage = store.pack.profile.currentStage;

    const head = `
      <div class="mat-panel-head">
        <strong>必要素材</strong>
        <div style="display:flex;align-items:center;gap:6px;">
          <div class="seg-group" role="group" aria-label="集計範囲">
            <button type="button" class="seg-btn" data-mat-act="scope" data-scope="now" aria-pressed="${this.scope === 'now'}">今作る</button>
            <button type="button" class="seg-btn" data-mat-act="scope" data-scope="all" aria-pressed="${this.scope === 'all'}">全目標</button>
          </div>
          ${isDialog ? `<button type="button" class="icon-btn" data-mat-act="close" aria-label="閉じる">${ic('ic-x', 20)}</button>` : ''}
        </div>
      </div>
    `;

    const isEmpty = reqs.craftable.length === 0 && reqs.materials.length === 0 && reqs.appraisals.length === 0 && reqs.artianTargets.length === 0;
    if (isEmpty) {
      return `${head}
        <div class="mat-panel-body">
          <div class="empty-state">
            ${ic('ic-guild-crest', 32, 'ic-glyph')}
            <p>目標装備に ★ を付けると、不足素材と狩るべきモンスターがここに自動集計されます。</p>
            <button type="button" class="btn-primary" data-mat-act="go-equipment">装備一覧から ★今作る を選ぶ</button>
          </div>
        </div>`;
    }

    // Block 0: Craftable Now
    const craftHtml = reqs.craftable.length ? `
      <div class="craftable-block">
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);">今すぐ作成可能 (${reqs.craftable.length})</div>
        ${reqs.craftable.map((c) => `
          <div class="craftable-item">
            <div class="craftable-top">
              <strong style="font-size:13px;">${esc(c.name)}</strong>
              <span class="pill-seal">作成可能！</span>
            </div>
            <button type="button" class="btn-primary btn-full" data-mat-act="craft" data-id="${esc(c.id)}" data-kind="${esc(c.kind)}" ${c.targetLv ? `data-lv="${c.targetLv}"` : ''}>
              ${ic('ic-check', 16)} 生産済にする（素材消費）
            </button>
          </div>
        `).join('')}
      </div>
    ` : '';

    // Block 1: Materials (2-row layout safe in 296px PC panel & 344px mobile)
    const matHtml = reqs.materials.length ? `
      <div>
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">素材で生産（モンスター狩猟・採取）</div>
        ${reqs.materials.map((m) => {
          const isOpen = this.expandedMats.has(m.materialId);
          const src = m.master?.sources?.[0];
          const srcMon = src?.monsterId ? data.byId.monsters.get(src.monsterId) : null;
          const srcUnlocked = !srcMon || isStageUnlocked(data, srcMon.unlockStage, curStage, spoilerOn);
          const srcLabel = srcMon
            ? (srcUnlocked ? `${srcMon.name}${src.part ? '・' + src.part : ''}` : '？？？（未到達）')
            : (src?.note || '採取');
          const modeTag = m.usedBy.some((u) => u.kind === 'weapon' && u.ancestors?.length)
            ? '<span class="pill">派生遡及</span>'
            : (m.usedBy.some((u) => u.kind === 'weapon' && u.craftMode === 'direct') ? '<span class="pill">直接</span>' : '');

          const detail = isOpen ? `
            <div class="detail-panel" style="margin-top:8px;">
              <div style="font-size:12px;font-weight:700;color:var(--text-muted);">使用予定の目標装備</div>
              ${m.usedBy.map((u) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;">
                  <span>${esc(u.name)} <span class="tnum muted">×${u.qty}</span></span>
                  ${u.hasDirectOption ? `
                    <button type="button" class="btn-outline btn-sm" data-mat-act="craft-mode" data-wpn="${esc(u.id)}" data-mode="${u.craftMode === 'direct' ? 'upgrade' : 'direct'}">
                      ${u.craftMode === 'direct' ? '派生遡及へ' : '直接生産へ'}
                    </button>
                  ` : ''}
                </div>
              `).join('')}
              ${srcMon && srcUnlocked ? `
                <button type="button" class="btn-outline btn-full" data-mat-act="go-monster" data-mon="${esc(srcMon.id)}" style="margin-top:4px;">
                  ${esc(srcMon.name)}の図鑑・弱点を見る →
                </button>
              ` : ''}
            </div>
          ` : '';

          return `
            <div class="mat-row ${m.shortage === 0 ? 'is-done' : ''}">
              <div class="mat-row-grid">
                <button type="button" class="mat-expand-btn" data-mat-act="expand" data-id="${esc(m.materialId)}" aria-expanded="${isOpen}">
                  <div class="mat-top-line">
                    <span class="mat-name">${esc(m.master?.name || m.materialId)} ${modeTag}</span>
                    <span class="mat-shortage tnum">${m.shortage > 0 ? `あと ${m.shortage}` : '✓ 達成'}</span>
                  </div>
                  <div class="mat-sub-line tnum">${esc(srcLabel)} · 所持 ${m.owned}/${m.needed} ▾</div>
                </button>
                <div class="mat-stepper-zone">
                  <button type="button" class="stepper-btn" data-mat-act="qty" data-id="${esc(m.materialId)}" data-delta="-1" aria-label="${esc(m.master?.name)}を減らす">−</button>
                  <button type="button" class="stepper-btn" data-mat-act="qty" data-id="${esc(m.materialId)}" data-delta="1" aria-label="${esc(m.master?.name)}を増やす">＋</button>
                </div>
              </div>
              ${detail}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    // Block 2: Appraisal / Melding & Artian
    const groupedApp = {};
    for (const a of reqs.appraisals) {
      const k = a.sourceType || 'melding';
      if (!groupedApp[k]) groupedApp[k] = [];
      groupedApp[k].push(a);
    }
    const appHtml = (reqs.appraisals.length || reqs.artianTargets.length) ? `
      <div style="padding-top:6px;">
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;">鑑定・マカ錬金で狙う（装飾品・アーティア）</div>
        ${Object.entries(groupedApp).map(([k, list]) => `
          <div style="margin-bottom:8px;">
            <div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:2px;">${esc(SOURCE_GROUPS[k] || k)}</div>
            ${list.map((d) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border-hairline);font-size:13px;">
                <span><span class="pill">${d.decoType === 'weapon' ? '武' : '防'}</span> ${esc(d.name)}</span>
                <strong class="tnum">あと ${d.shortage} <span class="muted" style="font-size:11px;">(${d.owned}/${d.target})</span></strong>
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

    return `${head}<div class="mat-panel-body">${craftHtml}${matHtml}${appHtml}</div>`;
  }
}
