/**
 * js/views/layeredView.js — Popular Female Layered Armor Library (女性デザイン重ね着ライブラリ)
 * - Tag & search filtering (可愛い / おしゃれ / ガーリー / 和風 / ゴシック / 姫・騎士 / カジュアル etc.)
 * - 5-part equipment recipe with ◆(Type2)/●(Type1)/表示なし badges, dye swatches & howToGet notes
 * - Quoted image URL + source link attribution with automatic Color-Palette Look Plate fallback
 * - 1-tap "未解放パーツをまとめて★目標にする" -> directly feeds Recommended Hunting Grounds!
 * - Infinite expansion via "+ コーデ追加", "複製してアレンジ", Quick Image URL, and Bulk JSON Import/Export
 */

import { esc, ic } from '../utils/dom.js';

const PART_DEFS = [
  { key: 'head',  label: '頭', icon: 'ic-part-head' },
  { key: 'chest', label: '胴', icon: 'ic-part-chest' },
  { key: 'arms',  label: '腕', icon: 'ic-part-arms' },
  { key: 'waist', label: '腰', icon: 'ic-part-waist' },
  { key: 'legs',  label: '脚', icon: 'ic-part-legs' }
];

const DESIGN_META = {
  type2:  { short: '◆', label: 'タイプ2（女性）' },
  type1:  { short: '●', label: 'タイプ1（男性）' },
  hidden: { short: '非表示', label: 'モデル非表示' },
  common: { short: '共通', label: '共通デザイン' }
};

function sanitizeUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^(https?:\/\/|\.\/|\/|data:image\/)/i.test(s)) return s;
  return '';
}

function sanitizeColor(hex, fallback = '#C8A96B') {
  const s = String(hex || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

export const layeredView = {
  id: 'layered',
  label: '重ね着コーデ',
  icon: 'ic-sparkle',
  order: 5,

  mount(container, ctx) {
    const { store, data, signal } = ctx;
    let query = '';
    let activeTag = 'all';
    let filterMode = 'all'; // 'all' | 'fav' | 'worn' | 'custom'

    const getCustomIdSet = () => new Set((store.pack.customData?.layered || []).map((x) => x.id));

    const getEffectiveVisual = (item, pack) => {
      const ov = pack.layered?.imageOverrides?.[item.id];
      return {
        imageUrl: sanitizeUrl(ov?.imageUrl ?? item.imageUrl),
        sourceName: (ov?.sourceName ?? item.sourceName) || '',
        sourceUrl: sanitizeUrl(ov?.sourceUrl ?? item.sourceUrl)
      };
    };

    const getAllTags = () => {
      const counts = new Map();
      for (const item of data.layered || []) {
        for (const t of item.tags || []) {
          counts.set(t, (counts.get(t) || 0) + 1);
        }
      }
      return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
    };

    const renderCards = () => {
      const pack = store.pack;
      const favSet = new Set(pack.layered?.favoriteIds || []);
      const wornSet = new Set(pack.layered?.wornIds || []);
      const ownedSet = new Set(pack.equipment?.ownedIds || []);
      const wishlist = pack.equipment?.wishlist || {};
      const customIds = getCustomIdSet();
      const qLower = query.trim().toLowerCase();

      const list = [...(data.layered || [])]
        .filter((item) => {
          if (filterMode === 'fav' && !favSet.has(item.id)) return false;
          if (filterMode === 'worn' && !wornSet.has(item.id)) return false;
          if (filterMode === 'custom' && !customIds.has(item.id)) return false;
          if (activeTag !== 'all' && !(item.tags || []).includes(activeTag)) return false;
          if (qLower) {
            const partsTxt = PART_DEFS.map((p) => {
              const pt = item.parts?.[p.key];
              return `${pt?.name || ''} ${pt?.howToGet || ''}`;
            }).join(' ');
            const hay = `${item.title} ${(item.tags || []).join(' ')} ${item.memo || ''} ${item.sourceName || ''} ${partsTxt}`.toLowerCase();
            if (!hay.includes(qLower)) return false;
          }
          return true;
        })
        .sort((a, b) => {
          const favDiff = (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0);
          if (favDiff !== 0) return favDiff;
          return (Number(b.popularity) || 50) - (Number(a.popularity) || 50);
        });

      if (!list.length) {
        return `
          <div class="empty-state">
            ${ic('ic-sparkle', 32, 'ic-glyph')}
            <p>条件に一致する重ね着コーデがありません。</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
              <button type="button" class="btn-outline" data-lay="reset">フィルタをリセット</button>
              <button type="button" class="btn-primary" data-lay="add">＋ 新しいコーデを追加</button>
            </div>
          </div>
        `;
      }

      return `<div class="layered-grid">${list.map((item) => {
        const isFav = favSet.has(item.id);
        const isWorn = wornSet.has(item.id);
        const isCustom = customIds.has(item.id);
        const vis = getEffectiveVisual(item, pack);
        const c1 = sanitizeColor(item.palette?.[0], '#C8A96B');
        const c2 = sanitizeColor(item.palette?.[1], '#353238');

        // Linked High Rank armors for Recommended Hunting Grounds integration
        const linkedArmorIds = [];
        const unownedArmorIds = [];
        for (const p of PART_DEFS) {
          const aid = item.parts?.[p.key]?.armorId;
          if (aid && data.byId.armors.has(aid) && !linkedArmorIds.includes(aid)) {
            linkedArmorIds.push(aid);
            if (!ownedSet.has(aid)) unownedArmorIds.push(aid);
          }
        }
        const ownedLinkedCount = linkedArmorIds.length - unownedArmorIds.length;
        const allUnownedWishlisted = unownedArmorIds.length > 0 && unownedArmorIds.every((id) => Boolean(wishlist[id]));

        return `
          <article class="layered-card">
            <div class="layered-visual" style="--lay-c1:${c1};--lay-c2:${c2};">
              <div class="layered-plate-fallback">
                <div class="layered-swatches" aria-hidden="true">
                  <span class="layered-swatch" style="background:${c1};"></span>
                  <span class="layered-swatch" style="background:${c2};"></span>
                </div>
                <div class="layered-plate-meta">
                  <span class="layered-plate-sub">FEMALE LAYERED LOOK</span>
                  <span class="layered-plate-hint">右上の 📷 から引用画像URLやスクショを設定できます</span>
                </div>
              </div>
              ${vis.imageUrl ? `<img class="layered-img" src="${esc(vis.imageUrl)}" alt="${esc(item.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.hidden=true">` : ''}
              <div class="layered-visual-actions">
                <button type="button" class="layered-fab-btn ${isFav ? 'is-fav' : ''}" data-lay="fav" data-id="${esc(item.id)}" aria-pressed="${isFav}" aria-label="お気に入り">
                  ${ic(isFav ? 'ic-heart' : 'ic-heart-o', 18)}
                </button>
                <button type="button" class="layered-fab-btn ${isWorn ? 'is-worn' : ''}" data-lay="worn" data-id="${esc(item.id)}" aria-pressed="${isWorn}" aria-label="作成・着用済">
                  ${ic('ic-check', 18)}
                </button>
                <button type="button" class="layered-fab-btn" data-lay="img" data-id="${esc(item.id)}" aria-label="引用画像URLを設定">
                  ${ic('ic-image', 18)}
                </button>
              </div>
            </div>

            <div class="layered-body">
              <div class="layered-head">
                <h2 class="layered-title">${esc(item.title)}</h2>
                <div class="layered-tags">
                  ${isCustom ? '<span class="pill pill-inv">マイ追加</span>' : ''}
                  ${(item.tags || []).map((t) => `<button type="button" class="pill" data-lay="pick-tag" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}
                </div>
              </div>

              ${vis.sourceName || vis.sourceUrl ? `
                <div class="layered-source">
                  <span class="muted">参考・引用元:</span>
                  ${vis.sourceUrl
                    ? `<a href="${esc(vis.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(vis.sourceName || vis.sourceUrl)} ↗</a>`
                    : `<span>${esc(vis.sourceName)}</span>`}
                </div>
              ` : ''}

              <div class="layered-parts">
                ${PART_DEFS.map((p) => {
                  const pt = item.parts?.[p.key] || { name: '—', design: 'type2' };
                  const dm = DESIGN_META[pt.design] || DESIGN_META.type2;
                  const hasArmor = Boolean(pt.armorId && data.byId.armors.has(pt.armorId));
                  const armOwned = hasArmor && ownedSet.has(pt.armorId);
                  const armTarget = hasArmor && !armOwned && Boolean(wishlist[pt.armorId]);
                  const pc1 = sanitizeColor(pt.color1, c1);
                  const pc2 = sanitizeColor(pt.color2, c2);

                  return `
                    <div class="layered-part-row">
                      <span class="layered-part-lbl">${ic(p.icon, 14, 'ic-glyph')} ${p.label}</span>
                      <div class="layered-part-main">
                        <div class="layered-part-name-line">
                          <strong class="layered-part-name">${esc(pt.name)}</strong>
                          <span class="pill" title="${esc(dm.label)}">${esc(dm.short)}</span>
                          ${armOwned ? '<span class="pill pill-owned">✓済</span>' : (armTarget ? '<span class="pill pill-alert">★目標</span>' : '')}
                        </div>
                        ${pt.howToGet ? `<div class="muted" style="font-size:11px;">${esc(pt.howToGet)}</div>` : ''}
                      </div>
                      ${pt.design !== 'hidden' ? `
                        <span class="layered-part-colors" title="着彩1 / 着彩2">
                          <span class="color-dot" style="background:${pc1};"></span>
                          <span class="color-dot" style="background:${pc2};"></span>
                        </span>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>

              ${item.memo ? `<p class="layered-memo">${esc(item.memo)}</p>` : ''}

              <div class="layered-foot">
                ${unownedArmorIds.length > 0 ? `
                  <button type="button" class="btn-primary btn-sm" style="flex:1;" data-lay="target-armors" data-id="${esc(item.id)}">
                    ${allUnownedWishlisted ? '★ 目標登録済（狩場を見る）' : `★ 未解放 ${unownedArmorIds.length}部位を目標へ`}
                  </button>
                ` : (linkedArmorIds.length > 0
                  ? `<span class="pill pill-owned tnum">✓ 連動防具 ${ownedLinkedCount}/${linkedArmorIds.length} 解放済</span>`
                  : '<span class="muted" style="font-size:11px;">イベ・交換・コラボ中心コーデ</span>')}
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn-outline btn-sm" data-lay="clone" data-id="${esc(item.id)}">アレンジ</button>
                  ${isCustom ? `
                    <button type="button" class="btn-outline btn-sm" data-lay="edit" data-id="${esc(item.id)}">編集</button>
                    <button type="button" class="btn-outline btn-sm btn-danger" data-lay="del" data-id="${esc(item.id)}">削除</button>
                  ` : ''}
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('')}</div>`;
    };

    const render = () => {
      const pack = store.pack;
      const total = (data.layered || []).length;
      const favCount = (pack.layered?.favoriteIds || []).length;
      const wornCount = (pack.layered?.wornIds || []).length;
      const customCount = (pack.customData?.layered || []).length;
      const tags = getAllTags();

      container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h1>重ね着ライブラリ</h1>
            <span class="pill tnum">女性デザイン · ${total}選</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-primary btn-sm" data-lay="add">＋ コーデ追加</button>
            <button type="button" class="btn-outline btn-sm" data-lay="bulk">一括追加 / JSON</button>
          </div>
        </div>

        <div class="search-row" style="padding-top:0;padding-bottom:6px;">
          <div class="search-box">
            ${ic('ic-search', 16)}
            <input type="search" class="search-input" id="lay-search-input" placeholder="コーデ名・着用装備（ラバラ、桜波等）・タグで検索..." value="${esc(query)}">
          </div>
        </div>

        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-lay="mode" data-val="all" aria-pressed="${filterMode === 'all'}">すべて (${total})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="fav" aria-pressed="${filterMode === 'fav'}">♥ お気に入り (${favCount})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="worn" aria-pressed="${filterMode === 'worn'}">✓ 着用済 (${wornCount})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="custom" aria-pressed="${filterMode === 'custom'}">✨ マイ追加 (${customCount})</button>
          </div>
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-lay="tag" data-val="all" aria-pressed="${activeTag === 'all'}">全テイスト</button>
            ${tags.map((t) => `
              <button type="button" class="quick-chip" data-lay="tag" data-val="${esc(t)}" aria-pressed="${activeTag === t}">${esc(t)}</button>
            `).join('')}
          </div>
        </div>

        <div id="lay-grid-root">${renderCards()}</div>
      `;
    };

    render();
    store.subscribe(() => {
      if (document.activeElement?.id === 'lay-search-input') {
        const root = container.querySelector('#lay-grid-root');
        if (root) { root.innerHTML = renderCards(); return; }
      }
      render();
    }, signal);

    container.addEventListener('input', (e) => {
      if (e.target.id === 'lay-search-input') {
        query = e.target.value;
        const root = container.querySelector('#lay-grid-root');
        if (root) root.innerHTML = renderCards();
      }
    }, { signal });

    container.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-lay]');
      if (!btn) return;
      const act = btn.dataset.lay;
      const id = btn.dataset.id;

      if (act === 'mode') { filterMode = btn.dataset.val; render(); return; }
      if (act === 'tag') { activeTag = btn.dataset.val; render(); return; }
      if (act === 'pick-tag') { activeTag = activeTag === btn.dataset.tag ? 'all' : btn.dataset.tag; render(); return; }
      if (act === 'reset') { query = ''; activeTag = 'all'; filterMode = 'all'; render(); return; }

      if (act === 'fav') {
        store.mutate((_, p) => {
          const set = new Set(p.layered.favoriteIds || []);
          if (set.has(id)) set.delete(id); else set.add(id);
          p.layered.favoriteIds = [...set];
        });
        return;
      }

      if (act === 'worn') {
        store.mutate((_, p) => {
          const set = new Set(p.layered.wornIds || []);
          if (set.has(id)) set.delete(id); else set.add(id);
          p.layered.wornIds = [...set];
        });
        return;
      }

      if (act === 'target-armors') {
        const item = data.byId.layered.get(id);
        if (!item) return;
        const ownedSet = new Set(store.pack.equipment.ownedIds || []);
        const wishlist = store.pack.equipment.wishlist || {};
        const targetsToAdd = PART_DEFS
          .map((p) => item.parts?.[p.key]?.armorId)
          .filter((aid) => aid && data.byId.armors.has(aid) && !ownedSet.has(aid));
        if (!targetsToAdd.length) return;

        const alreadyAll = targetsToAdd.every((aid) => Boolean(wishlist[aid]));
        if (alreadyAll) {
          ctx.openMaterials();
          return;
        }
        const prev = structuredClone(store.state);
        store.mutate((_, p) => {
          for (const aid of targetsToAdd) {
            if (!p.equipment.ownedIds.includes(aid)) {
              p.equipment.wishlist[aid] = { priority: 'now' };
            }
          }
        });
        ctx.toast.showUndo(`「${item.title}」の未解放防具 ${targetsToAdd.length}部位を ★目標に追加しました（おすすめ狩場に反映）`, {
          onUndo: () => store.restoreSnapshot(prev)
        });
        return;
      }

      if (act === 'del') {
        const prev = structuredClone(store.state);
        store.mutate((_, p) => {
          p.customData.layered = (p.customData.layered || []).filter((x) => x.id !== id);
          p.layered.favoriteIds = (p.layered.favoriteIds || []).filter((x) => x !== id);
          p.layered.wornIds = (p.layered.wornIds || []).filter((x) => x !== id);
          delete p.layered.imageOverrides[id];
        });
        await ctx.reloadData();
        ctx.toast.showUndo('カスタムコーデを削除しました', {
          onUndo: async () => {
            store.restoreSnapshot(prev);
            await ctx.reloadData();
          }
        });
        return;
      }

      if (act === 'add' || act === 'edit' || act === 'clone' || act === 'img' || act === 'bulk') {
        const { openLayeredModal } = await import('./layeredModal.js');
        openLayeredModal(ctx, { mode: act, id });
      }
    }, { signal });
  }
};
