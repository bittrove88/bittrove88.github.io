/**
 * js/views/monsterDetail.js — Dynamically imported Monster Detail View
 * - 40px In-Hunt Sticky Summary Bar
 * - Block 1: Target Part-Break Strip + Focus Weak-Point Callout
 * - Block 2: 5 Elements / 5 Ailments + Items / Hitzones
 * - Block 3: Linked Quests (出現クエスト一覧 with clear checks & obtainable materials)
 * - Block 4: Drop Materials (highlights ★ target-needed quantities + Reverse Equipment Jump)
 * - Block 5: Personal Hunt Log (Hunted count, Crowns, Memo)
 */

import { esc, ic, elemIcon, weaknessMark } from '../utils/dom.js';
import { aggregateRequirements, getMonsterNeededInfo, getQuestsForMonster, getQuestMaterialIds } from '../calculator.js';

const AILMENT_LABELS = { poison: '毒', sleep: '睡眠', paralysis: '麻痺', blast: '爆破', stun: '気絶' };
const ELEM_KEYS = ['fire', 'water', 'thunder', 'ice', 'dragon'];
const QUEST_CAT_LABELS = { free: 'フリー', side: 'サイド', tempered: '歴戦', event: 'イベ・TU', gathering: '採集' };

export function mountMonsterDetail(container, ctx, monsterId) {
  const { store, data, signal, router } = ctx;
  const mon = data.byId.monsters.get(monsterId);
  if (!mon) {
    container.innerHTML = `<div class="empty-state"><p>モンスターが見つかりません。</p><button type="button" class="btn-primary" id="md-back">図鑑へ戻る</button></div>`;
    container.querySelector('#md-back')?.addEventListener('click', () => router.navigate('monsters'), { signal });
    return;
  }

  const dropMats = data.materials.filter((m) => (m.sources || []).some((s) => s.monsterId === mon.id));
  const monQuests = getQuestsForMonster(mon.id, data);

  const inspectEquipUsing = (matId) => {
    let wpnCount = 0;
    let armCount = 0;
    for (const w of data.weapons) {
      if ([...(w.upgradeMaterials || []), ...(w.craftMaterials || [])].some((x) => x.materialId === matId)) wpnCount++;
    }
    for (const a of data.armors) {
      if ((a.materials || []).some((x) => x.materialId === matId)) armCount++;
    }
    return { total: wpnCount + armCount, defaultCat: wpnCount > 0 ? 'weapons' : 'armors' };
  };

  const render = () => {
    const pack = store.pack;
    const reqs = aggregateRequirements(data, pack, 'now');
    const needed = getMonsterNeededInfo(mon.id, data, reqs);
    const neededMap = new Map(needed.materials.map((m) => [m.materialId, m]));
    const doneSet = new Set(pack.progress.completedIds || []);
    const note = pack.monsterNotes[mon.id] || { huntedCount: 0, smallCrown: false, largeCrown: false, memo: '' };
    const mainWpnObj = (data.meta.weaponTypes || []).find((w) => w.id === pack.profile.primaryWeapon);
    const mainDmg = mainWpnObj?.dmg || 'slash';
    const topWeak = ELEM_KEYS.filter((k) => (mon.weaknesses?.[k] || 0) >= 3);

    container.innerHTML = `
      <div class="hunt-sticky-bar ${needed.parts.length ? 'has-break' : ''}">
        <div style="display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;">
          <button type="button" class="btn-outline btn-sm" data-md="back" style="min-height:32px;">← 図鑑</button>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(mon.name)}</span>
          ${topWeak.map((el) => `${elemIcon(el, 14)}◎`).join('')}
        </div>
        ${needed.parts.length ? `<span style="font-size:12px;white-space:nowrap;">要: ${esc(needed.parts[0])}</span>` : ''}
      </div>

      <div style="display:flex;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--border-hairline);">
        <div class="specimen-plate">
          ${ic(mon.speciesIcon || 'ic-sp-flying', 32, 'ic-glyph')}
          ${mon.image ? `<img src="${esc(mon.image)}" width="56" height="56" loading="lazy" decoding="async" alt="" onerror="this.hidden=true">` : ''}
        </div>
        <div>
          <h1>${esc(mon.name)}</h1>
          <div class="muted" style="font-size:12px;margin-top:2px;">
            ${esc(mon.species)} ｜ ${(mon.fields || []).map((f) => esc(data.meta.fields?.[f]?.name || f)).join('・')}
          </div>
        </div>
      </div>

      <!-- Block 1: Target Part-Break & Focus Weak-Point -->
      <div style="display:flex;flex-direction:column;gap:8px;padding:12px 0;border-bottom:1px solid var(--border-hairline);">
        ${needed.parts.length ? `
          <div class="part-break-strip" style="margin-bottom:0;">
            ${ic('ic-target', 16)} 目標連動・推奨部位破壊：${esc(needed.parts.join(' / '))}
          </div>
        ` : ''}
        <div class="focus-callout">
          ${ic('ic-target', 18)}
          <div>
            <div style="font-weight:700;font-size:12px;margin-bottom:2px;">傷口・集中弱点攻撃チャンス</div>
            <div>${esc(mon.focusWeakPoints || '—')}</div>
          </div>
        </div>
      </div>

      <!-- Block 2: Hunt Quick Grid -->
      <div class="sec-head"><h2 class="sec-title">狩猟早見（弱点・肉質・対策）</h2></div>
      <div style="padding:10px 0;display:flex;flex-direction:column;gap:10px;border-bottom:1px solid var(--border-hairline);">
        <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;text-align:center;">
          ${ELEM_KEYS.map((el) => {
            const v = mon.weaknesses?.[el] ?? 0;
            const jp = { fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍' }[el];
            return `<div style="padding:6px 2px;background:var(--bg-subtle);border-radius:var(--radius-control);border:1px solid ${v >= 3 ? 'var(--status-alert)' : 'var(--border-hairline)'};">
              <div style="display:inline-flex;align-items:center;gap:2px;font-size:11px;">${elemIcon(el, 15)}<span>${jp}</span></div>
              <div class="tnum" style="font-weight:700;margin-top:2px;">${weaknessMark(v)}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="hitzone-row" style="font-size:13px;">
          <span class="${mainDmg === 'slash' ? 'is-main' : ''}">斬: ${esc(mon.bestHitzones?.slash || '-')}</span>
          <span class="${mainDmg === 'blunt' ? 'is-main' : ''}">打: ${esc(mon.bestHitzones?.blunt || '-')}</span>
          <span class="${mainDmg === 'ammo' ? 'is-main' : ''}">弾: ${esc(mon.bestHitzones?.ammo || '-')}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;">
          <div>
            <span class="muted">状態異常:</span>
            ${Object.entries(AILMENT_LABELS).map(([k, l]) => `<span style="margin-right:6px;">${l}<strong>${weaknessMark(mon.ailments?.[k] ?? 0)}</strong></span>`).join('')}
          </div>
          <button type="button" class="btn-outline btn-sm" data-md="open-ailments">解除早見 →</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;">
          <span class="muted">破壊部位:</span>
          ${(mon.breakableParts || []).map((p) => `<span class="pill">${esc(p)}</span>`).join('')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;">
          <span class="muted">有効アイテム:</span>
          ${(mon.effectiveItems || []).map((it) => `<span class="pill">${esc(it)}</span>`).join('')}
        </div>
        ${mon.tips ? `<p style="font-size:13px;color:var(--text-muted);">${esc(mon.tips)}</p>` : ''}
      </div>

      <!-- Block 3: Linked Quests (出現クエスト＆獲得素材) -->
      ${monQuests.length ? `
        <div class="sec-head"><h2 class="sec-title">出現クエスト（狩場・クリア管理）</h2></div>
        <div class="list-stack">
          ${monQuests.map((q) => {
            const checked = doneSet.has(q.id);
            const fieldName = data.meta.fields?.[q.field]?.name || q.field;
            const matIds = [...getQuestMaterialIds(q, data)];
            return `
              <div class="list-row" style="padding:10px 0;">
                <div style="display:flex;align-items:flex-start;gap:10px;">
                  <button type="button" class="check-box" data-md="toggle-quest" data-qid="${esc(q.id)}" aria-pressed="${checked}" aria-label="${esc(q.title)}">
                    ${checked ? ic('ic-check', 18) : ''}
                  </button>
                  <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      <span class="pill">${esc(QUEST_CAT_LABELS[q.category] || q.category)} ${esc(q.stars || '')}</span>
                      <span class="pill">${esc(fieldName)}</span>
                    </div>
                    <strong style="font-size:13px;">${esc(q.title)}</strong>
                    <div style="display:flex;flex-wrap:wrap;gap:4px;">
                      ${matIds.map((mid) => {
                        const mat = data.byId.materials.get(mid);
                        const req = neededMap.get(mid);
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
          }).join('')}
        </div>
      ` : ''}

      <!-- Block 4: Drop Materials -->
      <div class="sec-head"><h2 class="sec-title">ドロップ素材（目標必要数＆使う装備）</h2></div>
      <div class="list-stack">
        ${dropMats.map((m) => {
          const src = (m.sources || []).find((s) => s.monsterId === mon.id);
          const reqMat = neededMap.get(m.id);
          const eqInfo = inspectEquipUsing(m.id);
          return `
            <div class="mat-row">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <strong style="font-size:13px;">${esc(m.name)}</strong>
                    ${reqMat ? `<span class="pill pill-alert tnum">目標で必要 ×${reqMat.needed}</span>` : ''}
                    ${src?.part ? `<span class="pill">部位: ${esc(src.part)}</span>` : ''}
                  </div>
                  <div class="muted" style="font-size:12px;margin-top:2px;">${esc(src?.note || '')}</div>
                </div>
                ${eqInfo.total > 0 ? `
                  <button type="button" class="btn-outline btn-sm" data-md="jump-mat" data-mat="${esc(m.id)}" data-cat="${eqInfo.defaultCat}">
                    使う装備 (${eqInfo.total}) →
                  </button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('') || '<div class="empty-state"><p>登録されたドロップ素材がありません。</p></div>'}
      </div>

      <!-- Block 5: Personal Hunt Log -->
      <div class="sec-head"><h2 class="sec-title">個人狩猟ログ・立ち回りメモ</h2></div>
      <div style="padding:12px 0;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="muted" style="font-size:13px;">討伐数</span>
            <button type="button" class="stepper-btn" data-md="hunt" data-delta="-1">−</button>
            <strong class="tnum" style="min-width:32px;text-align:center;">${note.huntedCount || 0}</strong>
            <button type="button" class="stepper-btn" data-md="hunt" data-delta="1">＋</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="choice-btn" data-md="crown" data-which="smallCrown" aria-pressed="${Boolean(note.smallCrown)}">${ic('ic-crown', 14)} 最小金冠</button>
            <button type="button" class="choice-btn" data-md="crown" data-which="largeCrown" aria-pressed="${Boolean(note.largeCrown)}">${ic('ic-crown', 14)} 最大金冠</button>
          </div>
        </div>
        <textarea class="field-textarea" id="md-memo-input" placeholder="自分用の立ち回りメモ（例：閃光調合分を持ち込む、怒り時は〇〇に注意）">${esc(note.memo || '')}</textarea>
      </div>
    `;
  };

  render();
  store.subscribe(() => {
    const active = document.activeElement?.id === 'md-memo-input';
    if (!active) render();
  }, signal);

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-md]');
    if (!btn) return;
    const act = btn.dataset.md;
    if (act === 'back') { router.navigate('monsters'); return; }
    if (act === 'open-ailments') { ctx.openTips('ailments'); return; }
    if (act === 'jump-mat') { router.navigate('equipment', { query: { cat: btn.dataset.cat || 'weapons', material: btn.dataset.mat } }); return; }
    if (act === 'toggle-quest') {
      const qid = btn.dataset.qid;
      store.mutate((_, p) => {
        const set = new Set(p.progress.completedIds);
        if (set.has(qid)) set.delete(qid); else set.add(qid);
        p.progress.completedIds = [...set];
      });
      return;
    }
    if (act === 'hunt') {
      store.mutate((_, p) => {
        const cur = p.monsterNotes[mon.id] || { huntedCount: 0, smallCrown: false, largeCrown: false, memo: '' };
        cur.huntedCount = Math.max(0, (cur.huntedCount || 0) + Number(btn.dataset.delta));
        p.monsterNotes[mon.id] = cur;
      });
      return;
    }
    if (act === 'crown') {
      const k = btn.dataset.which;
      store.mutate((_, p) => {
        const cur = p.monsterNotes[mon.id] || { huntedCount: 0, smallCrown: false, largeCrown: false, memo: '' };
        cur[k] = !cur[k];
        p.monsterNotes[mon.id] = cur;
      });
    }
  }, { signal });

  container.addEventListener('input', (e) => {
    if (e.target.id === 'md-memo-input') {
      store.mutate((_, p) => {
        const cur = p.monsterNotes[mon.id] || { huntedCount: 0, smallCrown: false, largeCrown: false, memo: '' };
        cur.memo = e.target.value;
        p.monsterNotes[mon.id] = cur;
      });
    }
  }, { signal });
}
