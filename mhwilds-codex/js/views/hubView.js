/**
 * js/views/hubView.js — Compact Hunter Dashboard (#hub)
 * Designed as a "3-second check" home screen without duplicating other tabs:
 * 1. Compact Hunter Profile Card (Identity + easy inline Edit + integrated 3-cell Progress Strip)
 * 2. Priority Hunting Ground Digest (top 1–2 quests from ★ targets; full list lives in #hunting)
 * 3. Next Recommended Weapons (top 3 craftable upgrades for current stage & main/sub weapons)
 * 4. Favorite Layered Outfits Quick Strip (horizontal preview when favorited, compact link otherwise)
 */

import { esc, ic, elemIcon, sharpnessBar } from '../utils/dom.js';
import {
  aggregateRequirements,
  recommendNextWeapons,
  computeCollectionStats
} from '../calculator.js';
import { cycleWishlistItem, markEquipmentOwned } from '../components/actions.js';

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

    const render = () => {
      const pack = store.pack;
      const prof = pack.profile;
      const stages = data.meta.stages || [];
      const curStageObj = stages.find((s) => s.id === prof.currentStage) || stages[0];
      const stageShort = (curStageObj?.label || 'Ch.1').split(' ')[0];
      const stageFull = curStageObj?.label || stageShort;
      const stageShortById = (id) => stages.find((s) => s.id === id)?.label?.split(' ')[0] || id;
      const nextStageIdx = stages.findIndex((s) => s.id === prof.currentStage) + 1;
      const nextStage = nextStageIdx > 0 && nextStageIdx < stages.length ? stages[nextStageIdx] : null;

      const wpnMap = new Map((data.meta.weaponTypes || []).map((w) => [w.id, w]));
      const favWpns = Array.isArray(prof.favoriteWeapons)
        ? prof.favoriteWeapons.filter((id) => wpnMap.has(id))
        : [prof.primaryWeapon, prof.secondaryWeapon].filter((id) => wpnMap.has(id));
      const favWpnSet = new Set(favWpns);
      const isMale = prof.hunterBodyType === 'male';

      const reqs = aggregateRequirements(data, pack, 'all');
      const recWeapons = recommendNextWeapons(data, pack, true, 3);
      const stats = computeCollectionStats(data, pack);

      const favIds = pack.layered?.favoriteIds || [];
      const allLayered = data.layered || [];
      const favOutfits = favIds
        .map((id) => allLayered.find((o) => o.id === id))
        .filter(Boolean)
        .slice(0, 6);

      // 1. Compact Hunter Profile Card + Integrated Progress Strip + Inline Editor
      const profileEditorHtml = profileOpen ? `
        <div class="profile-editor">
          <div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">
            <label>
              <span class="muted" style="font-size:12px;">ハンター名（任意）</span>
              <input type="text" maxlength="20" class="field-input" id="hub-name-input" placeholder="ハンター" value="${esc(prof.hunterName || '')}">
            </label>
            <label>
              <span class="muted" style="font-size:12px;">HR</span>
              <input type="number" min="1" max="999" class="field-input tnum" id="hub-hr-input" value="${esc(prof.hr)}">
            </label>
          </div>
          <label>
            <span class="muted" style="font-size:12px;">ストーリー進行度（作れる装備の自動絞込に連動）</span>
            <select class="field-select" id="hub-stage-select">
              ${stages.map((s) => `<option value="${s.id}" ${s.id === prof.currentStage ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>
          </label>
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span class="muted" style="font-size:12px;">お気に入り武器（複数選択可 · ${favWpns.length ? `${favWpns.length}種選択中` : '未選択＝全武器種'}）</span>
              ${favWpns.length ? '<button type="button" class="btn-outline btn-sm" style="min-height:26px;font-size:11px;padding:0 8px;" data-hub="clear-fav-wpns">全解除</button>' : ''}
            </div>
            <div class="wpn-multi-grid">
              ${(data.meta.weaponTypes || []).map((w) => `
                <button type="button" class="wpn-multi-btn" data-hub="toggle-fav-wpn" data-wpn="${esc(w.id)}" aria-pressed="${favWpnSet.has(w.id)}">
                  ${ic(`ic-wpn-${w.id}`, 16, 'ic-glyph')}
                  <span>${esc(w.short)}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="muted" style="font-size:12px;">ハンタータイプ</span>
            <div class="seg-group">
              <button type="button" class="seg-btn" data-hub="pick-body" data-body="female" aria-pressed="${!isMale}">女性</button>
              <button type="button" class="seg-btn" data-hub="pick-body" data-body="male" aria-pressed="${isMale}">男性</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${nextStage ? `<button type="button" class="btn-primary btn-sm" data-hub="advance-stage" data-next="${nextStage.id}">次ステージへ（${esc(nextStage.label.split(' ')[0])}） →</button>` : ''}
            <button type="button" class="btn-outline btn-sm" style="margin-left:auto;" data-hub="close-profile">完了</button>
          </div>
        </div>
      ` : '';

      const favWpnsMetaHtml = favWpns.length
        ? favWpns.slice(0, 4).map((id) => `<span class="hunter-meta-item">${ic(`ic-wpn-${id}`, 15, 'ic-glyph')} ${esc(wpnMap.get(id)?.short || id)}</span>`).join('<span aria-hidden="true">/</span>')
          + (favWpns.length > 4 ? `<span class="pill tnum">+${favWpns.length - 4}</span>` : '')
        : '<span class="hunter-meta-item">全武器種</span>';

      const hunterCardHtml = `
        <section class="hunter-card" aria-label="ハンタープロフィール">
          <div class="hunter-card-top">
            <div class="hunter-card-id">
              ${ic('ic-guild-crest', 20, 'brand-crest')}
              <div class="hunter-card-name-wrap">
                <strong class="hunter-card-name">${esc(prof.hunterName?.trim() || 'ハンター')}</strong>
                <span class="pill pill-inv tnum">HR ${esc(prof.hr)}</span>
                <span class="pill">${esc(stageShort)}</span>
              </div>
            </div>
            <button type="button" class="btn-outline btn-sm" data-hub="toggle-profile" aria-expanded="${profileOpen}">
              ${profileOpen ? '閉じる' : '設定・編集'}
            </button>
          </div>
          <div class="hunter-card-meta">
            ${favWpnsMetaHtml}
            <span aria-hidden="true">·</span>
            <span>${isMale ? '男性' : '女性'}</span>
            <span aria-hidden="true">·</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(stageFull)}</span>
          </div>
          ${profileEditorHtml}
          <div class="hunter-card-stats">
            <button type="button" class="hunter-stat-cell" data-hub="go-progress">
              <span class="hunter-stat-lbl">クエ・進捗</span>
              <span class="hunter-stat-val tnum">${stats.progPct}%</span>
              <span class="hunter-stat-sub tnum">${stats.progDone}/${stats.progTotal}</span>
              <div class="hairline-bar"><span style="width:${stats.progPct}%"></span></div>
            </button>
            <button type="button" class="hunter-stat-cell" data-hub="go-equip">
              <span class="hunter-stat-lbl">装備所持</span>
              <span class="hunter-stat-val tnum">${stats.eqPct}%</span>
              <span class="hunter-stat-sub tnum">${stats.eqOwned}/${stats.eqTotal}</span>
              <div class="hairline-bar"><span style="width:${stats.eqPct}%"></span></div>
            </button>
            <button type="button" class="hunter-stat-cell" data-hub="open-mats">
              <span class="hunter-stat-lbl">おすすめ狩場</span>
              <span class="hunter-stat-val tnum">${reqs.totalHuntingGrounds}件</span>
              <span class="hunter-stat-sub tnum">目標 ${reqs.totalTargets} · 重ね着 ${favIds.length}</span>
              <div class="hairline-bar"><span style="width:${Math.min(100, reqs.totalTargets * 20)}%"></span></div>
            </button>
          </div>
        </section>
      `;

      // 2. Priority Hunting Ground Digest (top 2 only; full list lives in #hunting)
      const groundsHtml = reqs.recommendedHuntingGrounds.length ? `
        <div class="hunt-plan-list">
          ${reqs.recommendedHuntingGrounds.slice(0, 2).map((g, idx) => {
            const q = g.quest;
            const catLbl = QUEST_CAT_LABELS[q.category] || q.category;
            return `
              <article class="hunt-plan-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                    <span class="pill ${idx === 0 ? 'pill-inv' : ''}">${idx === 0 ? '★ 最優先' : `#${idx + 1}`}</span>
                    <span class="pill">${esc(catLbl)} ${esc(q.stars || '')}</span>
                    <span class="pill">${esc(g.fieldName)}</span>
                    ${!g.unlocked ? `<span class="pill">要${esc(stageShortById(q.unlockStage))}</span>` : ''}
                  </div>
                  <button type="button" class="chip-state" style="min-height:30px;padding:0 10px;font-size:11px;white-space:nowrap;flex-shrink:0;" data-hub="toggle-quest" data-qid="${esc(q.id)}" data-state="${g.completed ? 'owned' : 'none'}">
                    ${g.completed ? '✓ クリア' : '未クリア'}
                  </button>
                </div>
                <strong style="font-size:14px;line-height:1.35;">${esc(q.title)}</strong>
                ${g.monsters.length ? `
                  <div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;">
                    ${g.monsters.map((mon) => {
                      const topWeak = Object.entries(mon.weaknesses || {}).filter(([, v]) => v >= 3).slice(0, 2);
                      return `<button type="button" class="mon-link-pill" data-hub="go-mon" data-mon="${esc(mon.id)}">
                        ${esc(mon.name)} ${topWeak.map(([el]) => `${elemIcon(el, 12)}◎`).join('')} →
                      </button>`;
                    }).join('')}
                  </div>
                ` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:12px;">
                  ${g.matchedMaterials.map((m) => `<span class="pill pill-alert tnum">${esc(m.name)} ×${m.needed}</span>`).join('')}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="hub-quick-banner" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div class="muted" style="font-size:12px;">作りたい装備に <strong>★</strong> を入れるか重ね着をお気に入り登録すると、今行くべき最優先クエストがここに表示されます。</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-primary btn-sm" data-hub="go-equip">装備から ★ を選ぶ</button>
            <button type="button" class="btn-outline btn-sm" data-hub="go-layered">重ね着カタログを見る</button>
          </div>
        </div>
      `;

      // 3. Next Recommended Weapons (top 3 for current stage & main/sub weapon types)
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
        <div class="hub-quick-banner">
          <span class="muted" style="font-size:12px;">${esc(stageShort)}までで作れるマイ武器候補はすべて所有済です。</span>
          <button type="button" class="btn-outline btn-sm" data-hub="go-equip">武器一覧 →</button>
        </div>
      `;

      // 4. Favorite Layered Outfits Quick Strip
      const layeredSectionHtml = favOutfits.length ? `
        <div class="sec-head">
          <h2 class="sec-title">お気に入り重ね着（${favIds.length}着）</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="go-layered">カタログへ →</button>
        </div>
        <div class="hub-fav-strip">
          ${favOutfits.map((item) => {
            const ov = pack.layered?.imageOverrides?.[item.id];
            const imgSrc = ov?.imageUrl || item.imageUrl || '';
            return `
              <button type="button" class="hub-fav-card" data-hub="go-layered">
                <div class="hub-fav-thumb">
                  ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(item.title)}" loading="lazy" decoding="async" style="object-position:${esc(item.imagePos || '50% 18%')};">` : ''}
                  ${item.code ? `<span class="hub-fav-code tnum">${esc(item.code)}</span>` : ''}
                </div>
                <div class="hub-fav-title">${esc(item.title)}</div>
              </button>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="sec-head">
          <h2 class="sec-title">重ね着カタログ</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="go-layered">全${allLayered.length}選を見る →</button>
        </div>
        <div class="hub-quick-banner">
          <span class="muted" style="font-size:12px;">気になる重ね着を ♥ お気に入りすると、必要な未所持防具と狩場が自動で連動します。</span>
          <button type="button" class="btn-outline btn-sm" data-hub="go-layered">探す</button>
        </div>
      `;

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">ホーム</h1>
        </div>
        ${hunterCardHtml}

        <div class="sec-head">
          <h2 class="sec-title">いま最優先の狩場</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="open-mats">
            ${reqs.totalHuntingGrounds > 0 ? `全${reqs.totalHuntingGrounds}件を見る →` : '狩場タブ →'}
          </button>
        </div>
        ${groundsHtml}

        <div class="sec-head">
          <h2 class="sec-title">次におすすめの武器（${esc(stageShort)}まで）</h2>
          <button type="button" class="btn-outline btn-sm" data-hub="go-equip">武器一覧 →</button>
        </div>
        ${recWeaponsHtml}

        ${layeredSectionHtml}
      `;
    };

    render();
    store.subscribe(() => {
      // Avoid clobbering active text/number input focus inside profile editor
      const activeId = document.activeElement?.id;
      if (activeId === 'hub-name-input' || activeId === 'hub-hr-input') return;
      render();
    }, signal);

    container.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-hub]');
      if (!btn) return;
      const act = btn.dataset.hub;

      if (act === 'toggle-profile') { profileOpen = !profileOpen; render(); return; }
      if (act === 'close-profile') { profileOpen = false; render(); return; }
      if (act === 'toggle-fav-wpn') {
        const wid = btn.dataset.wpn;
        store.mutate((_, p) => {
          const cur = Array.isArray(p.profile.favoriteWeapons)
            ? [...p.profile.favoriteWeapons]
            : [p.profile.primaryWeapon, p.profile.secondaryWeapon].filter(Boolean);
          const idx = cur.indexOf(wid);
          if (idx >= 0) cur.splice(idx, 1);
          else cur.push(wid);
          p.profile.favoriteWeapons = cur;
          p.profile.primaryWeapon = cur[0] || 'great_sword';
        });
        return;
      }
      if (act === 'clear-fav-wpns') {
        store.mutate((_, p) => {
          p.profile.favoriteWeapons = [];
        });
        return;
      }
      if (act === 'pick-body') {
        store.mutate((_, p) => { p.profile.hunterBodyType = btn.dataset.body; });
        return;
      }
      if (act === 'advance-stage') {
        const nextId = btn.dataset.next;
        const lbl = (data.meta.stages || []).find((s) => s.id === nextId)?.label || nextId;
        store.mutate((_, p) => { p.profile.currentStage = nextId; });
        ctx.toast.showSimple(`進行度を「${lbl}」へ進めました`);
        return;
      }
      if (act === 'wpn-wl') { cycleWishlistItem(ctx, btn.dataset.id); return; }
      if (act === 'wpn-own') { markEquipmentOwned(ctx, btn.dataset.id, { kind: 'weapon' }); return; }
      if (act === 'toggle-quest') {
        const qid = btn.dataset.qid;
        store.mutate((_, p) => {
          const set = new Set(p.progress.completedIds);
          if (set.has(qid)) set.delete(qid); else set.add(qid);
          p.progress.completedIds = [...set];
        });
        return;
      }
      if (act === 'go-mon') { router.navigate('monsters', { param: btn.dataset.mon }); return; }
      if (act === 'go-progress') { router.navigate('progress'); return; }
      if (act === 'go-equip') { router.navigate('equipment', { query: { cat: 'weapons' } }); return; }
      if (act === 'go-layered') { router.navigate('layered'); return; }
      if (act === 'open-mats') { ctx.openMaterials(); return; }
    }, { signal });

    container.addEventListener('change', (e) => {
      const id = e.target.id;
      if (id === 'hub-name-input') {
        store.mutate((_, p) => { p.profile.hunterName = e.target.value.trim().slice(0, 20); });
        render();
      } else if (id === 'hub-hr-input') {
        const v = Math.max(1, Math.min(999, Number(e.target.value) || 1));
        store.mutate((_, p) => { p.profile.hr = v; });
        render();
      } else if (id === 'hub-stage-select') {
        store.mutate((_, p) => { p.profile.currentStage = e.target.value; });
      }
    }, { signal });
  }
};
