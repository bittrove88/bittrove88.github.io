/**
 * js/views/layeredView.js — ZOZO / WEAR-Style Female Layered Armor Tile Catalog
 * - Clean portrait 3:4 lookbook tiles (3-col mobile / 4-col PC) with photo-first hierarchy
 * - Tap any tile to open rich Detail Sheet (#layered-detail-dialog) with full photo,
 *   5-part equipment breakdown, dye swatches, source attribution, Hunting Grounds sync & Prev/Next browsing
 * - Infinite expansion via "+ コーデ追加", "複製してアレンジ", Quick Image URL, and Bulk JSON Import/Export
 */

import { esc, ic } from '../utils/dom.js';
import { isStageUnlocked } from '../calculator.js';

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

function shortPartName(name) {
  const s = String(name || '').trim();
  if (!s || s === '表示なし' || s === 'なし' || s === '—') return '';
  return s.replace(/[αβγ]$/, '').replace(/(ヘルム|メイル|アーム|コイル|グリーヴ|ブーツ|スーツ|ベスト|コート|グラブ|フット|ボディ|キャップ|バイザー|マスク|バンド)$/, '').trim() || s;
}

export const layeredView = {
  id: 'layered',
  label: '重ね着コーデ',
  icon: 'ic-sparkle',
  order: 4,

  mount(container, ctx) {
    const { store, data, signal } = ctx;
    const detailDialog = document.getElementById('layered-detail-dialog');

    let query = '';
    let activeTag = 'all';
    let filterMode = 'all'; // 'all' | 'fav' | 'worn' | 'custom'
    let craftableOnly = false;
    let sortMode = 'similar'; // 'similar' | 'popular' | 'new'
    let activeDetailId = null;

    const stageShortById = (id) => (data.meta?.stages || []).find((s) => s.id === id)?.label?.split(/[\s（(]/)[0] || id;
    const isOutfitCraftable = (item, curStage) => {
      for (const p of PART_DEFS) {
        const aid = item.parts?.[p.key]?.armorId;
        if (!aid) continue;
        const arm = data.byId.armors.get(aid);
        if (arm && !isStageUnlocked(data, arm.unlockStage, curStage, true)) return false;
      }
      return true;
    };

    const getCustomIdSet = () => new Set((store.pack.customData?.layered || []).map((x) => x.id));

    // Build stable sequential display code (#001.. for female, M001.. for male, MY-01.. for custom)
    const getCodeMap = () => {
      const customIds = getCustomIdSet();
      const map = new Map();
      let fIdx = 1;
      let mIdx = 1;
      let customIdx = 1;
      for (const item of data.layered || []) {
        if (customIds.has(item.id)) {
          map.set(item.id, `MY-${String(customIdx++).padStart(2, '0')}`);
        } else if (item.gender === 'male') {
          const n = Number(item.maleOrder) || mIdx;
          map.set(item.id, `M${String(n).padStart(3, '0')}`);
          mIdx++;
        } else {
          const n = Number(item.clusterOrder) || fIdx;
          map.set(item.id, `#${String(n).padStart(3, '0')}`);
          fIdx++;
        }
      }
      return map;
    };

    const getEffectiveVisual = (item, pack) => {
      const ov = pack.layered?.imageOverrides?.[item.id];
      return {
        imageUrl: sanitizeUrl(ov?.imageUrl ?? item.imageUrl),
        sourceName: (ov?.sourceName ?? item.sourceName) || '',
        sourceUrl: sanitizeUrl(ov?.sourceUrl ?? item.sourceUrl)
      };
    };

    const getGenderFilter = () => (store.pack.profile?.hunterBodyType === 'male' ? 'male' : 'female');

    const matchesGender = (item, gf) => {
      const g = item.gender || 'female';
      return g === gf || g === 'unisex';
    };

    const getAllTags = (gf = getGenderFilter()) => {
      const counts = new Map();
      for (const item of data.layered || []) {
        if (!matchesGender(item, gf)) continue;
        for (const t of item.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
      }
      const FEMALE_PRIORITY_TAGS = [
        '可愛い', 'ガーリー', 'エレガント', 'セクシー',
        'カジュアル', 'ストリート', 'きれいめ', 'スポーティ',
        'リゾート', 'クール', 'ゴシック', 'アサシン',
        '個性派・ユニーク', 'スチームパンク',
        '制服・メイド', '和風・チャイナ', '魔女・ファンタジー', '姫・騎士',
        'ケモ耳・冬服', 'ミリタリー', 'サイバー・SF', 'キャラ風', '海外コーデ'
      ];
      const MALE_PRIORITY_TAGS = [
        '重装・騎士', 'ダーク・漆黒', 'マッスル・格闘', '侍・武者', 'ワイルド・蛮族',
        'フォーマル・執事', 'ガンマン・ウエスタン', 'アサシン',
        'ミリタリー', 'サイバー・SF', 'スチームパンク',
        'カジュアル', 'ストリート', '魔導・ファンタジー',
        '個性派・ユニーク', 'キャラ風', 'リゾート', 'クール', '海外コーデ'
      ];
      const PRIORITY_TAGS = gf === 'male' ? MALE_PRIORITY_TAGS : FEMALE_PRIORITY_TAGS;
      return [...counts.keys()].sort((a, b) => {
        const ia = PRIORITY_TAGS.indexOf(a);
        const ib = PRIORITY_TAGS.indexOf(b);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        return (counts.get(b) || 0) - (counts.get(a) || 0);
      });
    };

    const SEARCH_SYNONYMS = {
      'スカート': ['ガーリー', 'エレガント', '制服・メイド', 'ラバラコイル', 'ブロッサム', 'メルホア', 'ダハディラ'],
      '普段着': ['カジュアル', 'ストリート', 'きれいめ', 'スポーティ'],
      '私服': ['カジュアル', 'ストリート', 'きれいめ'],
      '肌見せ': ['セクシー', 'リゾート', 'スポーティ', 'マッスル・格闘', 'ワイルド・蛮族'],
      '筋肉': ['マッスル・格闘', 'ワイルド・蛮族', '一枚羽根', 'コンガ', 'ドーベル', 'アジャラ'],
      'マッチョ': ['マッスル・格闘', 'ワイルド・蛮族', '一枚羽根', 'コンガ', 'ドーベル'],
      'マッスル': ['マッスル・格闘', 'ワイルド・蛮族'],
      'へそ出し': ['セクシー', 'スポーティ', 'チャタメイル', 'ブランゴ'],
      '水着': ['リゾート', 'クリーク', 'ダイバー'],
      'ドレス': ['エレガント', 'ゴシック'],
      '忍者': ['アサシン', '和風・チャイナ', '侍・武者'],
      'くノ一': ['アサシン', '和風・チャイナ'],
      '鎧': ['重装・騎士', '姫・騎士'],
      '騎士': ['重装・騎士', '姫・騎士'],
      'スーツ': ['フォーマル・執事', 'きれいめ'],
      '奇抜': ['個性派・ユニーク'],
      'ピエロ': ['個性派・ユニーク'],
      'ネタ': ['個性派・ユニーク'],
      '海賊': ['スチームパンク'],
      'レトロ': ['スチームパンク'],
      'アンティーク': ['スチームパンク']
    };

    const getFilteredList = () => {
      const pack = store.pack;
      const favSet = new Set(pack.layered?.favoriteIds || []);
      const wornSet = new Set(pack.layered?.wornIds || []);
      const customIds = getCustomIdSet();
      const codeMap = getCodeMap();
      const gf = getGenderFilter();
      const qLower = query.trim().toLowerCase();
      const extraTerms = Object.entries(SEARCH_SYNONYMS)
        .filter(([k]) => qLower.includes(k))
        .flatMap(([, vals]) => vals.map((v) => v.toLowerCase()));

      const curStage = pack.profile?.currentStage || 'ch1';
      const arr = [...(data.layered || [])].filter((item) => {
        if (!matchesGender(item, gf)) return false;
        if (filterMode === 'fav' && !favSet.has(item.id)) return false;
        if (filterMode === 'worn' && !wornSet.has(item.id)) return false;
        if (filterMode === 'custom' && !customIds.has(item.id)) return false;
        if (craftableOnly && !isOutfitCraftable(item, curStage)) return false;
        if (activeTag !== 'all' && !(item.tags || []).includes(activeTag)) return false;
        if (qLower) {
          const code = (codeMap.get(item.id) || '').toLowerCase();
          const codeBare = code.replace(/^#0*/, '');
          const gLabel = item.gender === 'male' ? '男性 メンズ タイプ1' : (item.gender === 'unisex' ? '男女兼用 ユニセックス' : '女性 レディース タイプ2');
          const partsTxt = PART_DEFS.map((p) => {
            const pt = item.parts?.[p.key];
            return `${pt?.name || ''} ${pt?.howToGet || ''}`;
          }).join(' ');
          const hay = `${code} ${codeBare} ${gLabel} ${item.title} ${(item.tags || []).join(' ')} ${item.cluster || ''} ${item.memo || ''} ${item.sourceName || ''} ${partsTxt}`.toLowerCase();
          if (!hay.includes(qLower) && !extraTerms.some((t) => hay.includes(t))) return false;
        }
        return true;
      });

      if (sortMode === 'new') {
        arr.sort((a, b) => (customIds.has(b.id) ? 1 : 0) - (customIds.has(a.id) ? 1 : 0));
      } else if (sortMode === 'popular') {
        arr.sort((a, b) => {
          const favDiff = (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0);
          if (favDiff !== 0) return favDiff;
          return (Number(b.popularity) || 50) - (Number(a.popularity) || 50);
        });
      } else {
        // 'similar': keep similarity-clustered order from layered.json (custom additions first)
        arr.sort((a, b) => {
          const custDiff = (customIds.has(b.id) ? 1 : 0) - (customIds.has(a.id) ? 1 : 0);
          if (custDiff !== 0) return custDiff;
          return (Number(a.clusterOrder) || 9999) - (Number(b.clusterOrder) || 9999);
        });
      }
      return arr;
    };

    const renderDetailModal = (id) => {
      if (!detailDialog) return;
      const item = data.byId.layered.get(id);
      if (!item) {
        if (detailDialog.open) detailDialog.close();
        activeDetailId = null;
        return;
      }
      const prevScroll = activeDetailId === id
        ? (detailDialog.querySelector('.sheet-scroll-body')?.scrollTop || 0)
        : 0;
      activeDetailId = id;

      const pack = store.pack;
      const favSet = new Set(pack.layered?.favoriteIds || []);
      const wornSet = new Set(pack.layered?.wornIds || []);
      const ownedSet = new Set(pack.equipment?.ownedIds || []);
      const wishlist = pack.equipment?.wishlist || {};
      const customIds = getCustomIdSet();

      const isFav = favSet.has(item.id);
      const isWorn = wornSet.has(item.id);
      const isCustom = customIds.has(item.id);
      const vis = getEffectiveVisual(item, pack);
      const c1 = sanitizeColor(item.palette?.[0], '#C8A96B');
      const c2 = sanitizeColor(item.palette?.[1], '#353238');

      const list = getFilteredList();
      const codeMap = getCodeMap();
      const itemCode = codeMap.get(item.id) || '';
      const idx = list.findIndex((x) => x.id === item.id);
      const prevId = idx > 0 ? list[idx - 1].id : null;
      const nextId = idx >= 0 && idx < list.length - 1 ? list[idx + 1].id : null;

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
      const allUnownedWishlisted = unownedArmorIds.length > 0 && unownedArmorIds.every((aid) => Boolean(wishlist[aid]));

      const toastEl = document.getElementById('undo-toast');
      if (toastEl && detailDialog.contains(toastEl)) document.body.appendChild(toastEl);

      detailDialog.innerHTML = `
        <div class="mat-panel-head">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
            ${prevId ? `<button type="button" class="btn-outline btn-sm" data-ld="nav" data-id="${esc(prevId)}" aria-label="前のコーデ">←</button>` : ''}
            ${nextId ? `<button type="button" class="btn-outline btn-sm" data-ld="nav" data-id="${esc(nextId)}" aria-label="次のコーデ">→</button>` : ''}
            <strong class="tnum" style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(itemCode)}${idx >= 0 ? ` (${idx + 1}/${list.length})` : ''}</strong>
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="icon-btn ${isFav ? 'is-fav-ink' : ''}" data-ld="fav" data-id="${esc(item.id)}" aria-pressed="${isFav}" aria-label="お気に入り">
              ${ic(isFav ? 'ic-heart' : 'ic-heart-o', 20)}
            </button>
            <button type="button" class="icon-btn ${isWorn ? 'is-worn-ink' : ''}" data-ld="worn" data-id="${esc(item.id)}" aria-pressed="${isWorn}" aria-label="着用済">
              ${ic('ic-check', 20)}
            </button>
            <button type="button" class="icon-btn" data-ld="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
          </div>
        </div>

        <div class="sheet-scroll-body">
          <div class="layered-detail-wrap">
            <div class="layered-detail-hero" style="--lay-c1:${c1};--lay-c2:${c2};">
              <div class="layered-plate-fallback">
                <div class="layered-swatches" aria-hidden="true">
                  <span class="layered-swatch" style="background:${c1};"></span>
                  <span class="layered-swatch" style="background:${c2};"></span>
                </div>
                <div class="layered-plate-meta">
                  <span class="layered-plate-sub">${item.gender === 'male' ? 'MALE' : (item.gender === 'unisex' ? 'UNISEX' : 'FEMALE')} LAYERED LOOK</span>
                  <span class="layered-plate-hint">右下の 📷 から画像URL・スクショを変更できます</span>
                </div>
              </div>
              ${vis.imageUrl ? `<img class="layered-detail-img" src="${esc(vis.imageUrl)}" alt="${esc(item.title)}" referrerpolicy="no-referrer" onerror="this.hidden=true">` : ''}
              <button type="button" class="layered-detail-cam" data-ld="img" data-id="${esc(item.id)}" aria-label="画像URLを設定">
                ${ic('ic-image', 16)} 画像設定
              </button>
            </div>

            <div class="layered-detail-info">
              <div style="display:flex;flex-direction:column;gap:6px;">
                <div class="layered-tags">
                  ${itemCode ? `<span class="pill pill-inv tnum">${esc(itemCode)}</span>` : ''}
                  <span class="pill">${item.gender === 'male' ? '男性' : (item.gender === 'unisex' ? '男女兼用' : '女性')}</span>
                  ${isCustom ? '<span class="pill pill-inv">マイ追加</span>' : ''}
                  ${isWorn ? '<span class="pill pill-owned">✓ 着用済</span>' : ''}
                  ${(item.tags || []).map((t) => `<button type="button" class="pill" data-ld="pick-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}
                </div>
                <h2 style="font-size:18px;line-height:1.35;">${esc(item.title)}</h2>
                ${vis.sourceName || vis.sourceUrl ? `
                  <div class="layered-source">
                    <span class="muted">引用元:</span>
                    ${vis.sourceUrl
                      ? `<a href="${esc(vis.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(vis.sourceName || vis.sourceUrl)} ↗</a>`
                      : `<span>${esc(vis.sourceName)}</span>`}
                  </div>
                ` : ''}
              </div>

              ${item.memo ? `<p class="layered-detail-memo">${esc(item.memo)}</p>` : ''}

              <div>
                <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">着用アイテム（5部位レシピ）</div>
                <div class="layered-parts">
                  ${PART_DEFS.map((p) => {
                    const pt = item.parts?.[p.key] || { name: '—', design: 'type2' };
                    const dm = DESIGN_META[pt.design] || DESIGN_META.type2;
                    const hasArmor = Boolean(pt.armorId && data.byId.armors.has(pt.armorId));
                    const isHiddenPart = pt.design === 'hidden' || /^(非表示|表示なし|なし|インナー)/.test(pt.name || '');
                    const isDlcOnly = !hasArmor && !isHiddenPart;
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
                            ${armOwned ? '<span class="pill pill-owned">✓済</span>' : (armTarget ? '<span class="pill pill-alert">★目標</span>' : (isDlcOnly ? '<span class="pill">DLC・特典専用</span>' : ''))}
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
              </div>

              <div class="layered-detail-actions">
                ${unownedArmorIds.length > 0 ? `
                  <button type="button" class="btn-primary btn-full" data-ld="target-armors" data-id="${esc(item.id)}">
                    ${allUnownedWishlisted ? '★ 目標登録済（おすすめの狩場を開く）' : `★ 未解放 ${unownedArmorIds.length}部位を目標へ（狩場連動）`}
                  </button>
                ` : (linkedArmorIds.length > 0
                  ? `<div class="pill pill-owned tnum" style="justify-content:center;padding:8px;">✓ 連動防具 ${ownedLinkedCount}/${linkedArmorIds.length} 解放済</div>`
                  : '')}
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn-outline btn-sm" style="flex:1;" data-ld="clone" data-id="${esc(item.id)}">複製してアレンジ</button>
                  ${isCustom ? `
                    <button type="button" class="btn-outline btn-sm" style="flex:1;" data-ld="edit" data-id="${esc(item.id)}">編集</button>
                    <button type="button" class="btn-outline btn-sm btn-danger" data-ld="del" data-id="${esc(item.id)}">削除</button>
                  ` : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      if (!detailDialog.open) detailDialog.showModal();
      const scrollEl = detailDialog.querySelector('.sheet-scroll-body');
      if (scrollEl) scrollEl.scrollTop = prevScroll;
    };

    const renderTiles = () => {
      const pack = store.pack;
      const favSet = new Set(pack.layered?.favoriteIds || []);
      const wornSet = new Set(pack.layered?.wornIds || []);
      const customIds = getCustomIdSet();
      const codeMap = getCodeMap();
      const list = getFilteredList();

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

      return `
        <div class="zozo-meta-bar tnum">
          <span>${list.length} 件のコーデ</span>
          <div class="seg-group" role="group" aria-label="並び順">
            <button type="button" class="seg-btn" style="min-height:30px;padding:0 8px;font-size:11px;" data-lay="sort" data-val="similar" aria-pressed="${sortMode === 'similar'}">近い順</button>
            <button type="button" class="seg-btn" style="min-height:30px;padding:0 8px;font-size:11px;" data-lay="sort" data-val="popular" aria-pressed="${sortMode === 'popular'}">人気順</button>
            <button type="button" class="seg-btn" style="min-height:30px;padding:0 8px;font-size:11px;" data-lay="sort" data-val="new" aria-pressed="${sortMode === 'new'}">マイ優先</button>
          </div>
        </div>
        <div class="zozo-grid">
          ${list.map((item) => {
            const isFav = favSet.has(item.id);
            const isWorn = wornSet.has(item.id);
            const isCustom = customIds.has(item.id);
            const itemCode = codeMap.get(item.id) || '';
            const vis = getEffectiveVisual(item, pack);
            const c1 = sanitizeColor(item.palette?.[0], '#C8A96B');
            const c2 = sanitizeColor(item.palette?.[1], '#353238');

            // 2 short key pieces for ZOZO-style subtitle (e.g. "ラバラ / ブロッサム")
            const keyItems = [...new Set([
              shortPartName(item.parts?.chest?.name),
              shortPartName(item.parts?.waist?.name),
              shortPartName(item.parts?.legs?.name)
            ].filter(Boolean))].slice(0, 2).join(' × ');

            return `
              <article class="zozo-tile">
                <div class="zozo-thumb-wrap" style="--lay-c1:${c1};--lay-c2:${c2};">
                  <button type="button" class="zozo-open-btn" data-lay="open" data-id="${esc(item.id)}" aria-label="${esc(itemCode)} ${esc(item.title)}の詳細を見る">
                    <div class="zozo-fallback">
                      <div class="layered-swatches" aria-hidden="true">
                        <span class="layered-swatch" style="background:${c1};"></span>
                        <span class="layered-swatch" style="background:${c2};"></span>
                      </div>
                      <span class="zozo-fallback-lbl">${esc(keyItems || 'LAYERED LOOK')}</span>
                    </div>
                    ${vis.imageUrl ? `<img class="zozo-img" src="${esc(vis.imageUrl)}" alt="${esc(item.title)}"${item.imagePos ? ` style="object-position:${esc(item.imagePos)};"` : ''} loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.hidden=true">` : ''}
                    <span class="zozo-corner-badges">
                      ${itemCode ? `<span class="zozo-badge is-num">${esc(itemCode)}</span>` : ''}
                      ${isWorn ? '<span class="zozo-badge is-worn">✓済</span>' : ''}
                      ${isCustom ? '<span class="zozo-badge is-custom">MY</span>' : ''}
                      ${(item.tags || []).includes('海外コーデ') ? '<span class="zozo-badge is-global">海外</span>' : ''}
                    </span>
                  </button>
                  <button type="button" class="zozo-fav-btn ${isFav ? 'is-fav' : ''}" data-lay="fav" data-id="${esc(item.id)}" aria-pressed="${isFav}" aria-label="${esc(item.title)}をお気に入り">
                    ${ic(isFav ? 'ic-heart' : 'ic-heart-o', 16)}
                  </button>
                </div>
                <button type="button" class="zozo-caption" data-lay="open" data-id="${esc(item.id)}">
                  <div class="zozo-brand-line">${esc((item.tags || []).filter((t) => t !== '海外コーデ').slice(0, 2).join(' · ') || '重ね着コーデ')}</div>
                  <div class="zozo-title">${esc(item.title)}</div>
                  <div class="zozo-sub-line">
                    <span class="zozo-dots" aria-hidden="true">
                      <span class="color-dot" style="background:${c1};"></span>
                      <span class="color-dot" style="background:${c2};"></span>
                    </span>
                    <span class="zozo-key-parts">${esc(keyItems || item.sourceName || '')}</span>
                  </div>
                </button>
              </article>
            `;
          }).join('')}
        </div>
      `;
    };

    const render = () => {
      const pack = store.pack;
      const allItems = data.layered || [];
      const gf = getGenderFilter();
      const femaleCount = allItems.filter((x) => (x.gender || 'female') === 'female' || x.gender === 'unisex').length;
      const maleCount = allItems.filter((x) => x.gender === 'male' || x.gender === 'unisex').length;
      const scopedItems = allItems.filter((x) => matchesGender(x, gf));
      const scopedIds = new Set(scopedItems.map((x) => x.id));
      const favCount = (pack.layered?.favoriteIds || []).filter((id) => scopedIds.has(id)).length;
      const wornCount = (pack.layered?.wornIds || []).filter((id) => scopedIds.has(id)).length;
      const customCount = (pack.customData?.layered || []).filter((x) => matchesGender(x, gf)).length;
      const tags = getAllTags(gf);
      if (activeTag !== 'all' && !tags.includes(activeTag)) activeTag = 'all';
      const tagCounts = new Map();
      for (const item of scopedItems) {
        for (const t of item.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }

      const curStage = pack.profile?.currentStage || 'ch1';
      const stageShort = stageShortById(curStage);
      const stages = data.meta?.stages || [];

      container.innerHTML = `
        <div class="page-head">
          <h1 class="page-title">重ね着カタログ</h1>
          <div class="page-head-actions">
            <button type="button" class="btn-primary btn-sm" data-lay="add">＋ 追加</button>
            <button type="button" class="btn-outline btn-sm" data-lay="bulk">一括 / JSON</button>
          </div>
        </div>

        <div class="cat-tabs" role="tablist" aria-label="ハンタータイプ切替" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:4px;">
          <button type="button" class="cat-tab tnum" role="tab" data-lay="gender" data-val="female" aria-selected="${gf === 'female'}">女性 (${femaleCount})</button>
          <button type="button" class="cat-tab tnum" role="tab" data-lay="gender" data-val="male" aria-selected="${gf === 'male'}">男性 (${maleCount})</button>
        </div>

        <div class="search-row">
          <div class="search-box">
            ${ic('ic-search', 16)}
            <input type="search" class="search-input" id="lay-search-input" placeholder="番号(#042)・コーデ名・装備（ラバラ等）・タグで検索..." value="${esc(query)}">
          </div>
        </div>

        <div class="quick-row" style="flex-direction:column;align-items:stretch;gap:6px;">
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-lay="mode" data-val="all" aria-pressed="${filterMode === 'all'}">すべて (${scopedItems.length})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="fav" aria-pressed="${filterMode === 'fav'}">♥ お気に入り (${favCount})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="worn" aria-pressed="${filterMode === 'worn'}">✓ 着用済 (${wornCount})</button>
            <button type="button" class="quick-chip" data-lay="mode" data-val="custom" aria-pressed="${filterMode === 'custom'}">✨ マイ追加 (${customCount})</button>
            <button type="button" class="quick-chip" data-lay="toggle-craftable" aria-pressed="${craftableOnly}">
              ${craftableOnly ? `✓ ${esc(stageShort)}で作れるのみ` : `今作れるのみ (${esc(stageShort)})`}
            </button>
            <select class="quick-stage-select" id="lay-stage-select" aria-label="進行度ステージ切替">
              ${stages.map((s) => `<option value="${esc(s.id)}" ${s.id === curStage ? 'selected' : ''}>進行:${esc(stageShortById(s.id))}</option>`).join('')}
            </select>
          </div>
          <div class="quick-scroll">
            <button type="button" class="quick-chip" data-lay="tag" data-val="all" aria-pressed="${activeTag === 'all'}">全カテゴリ</button>
            ${tags.map((t) => `
              <button type="button" class="quick-chip" data-lay="tag" data-val="${esc(t)}" aria-pressed="${activeTag === t}">${esc(t)} (${tagCounts.get(t) || 0})</button>
            `).join('')}
          </div>
        </div>

        <div id="lay-grid-root">${renderTiles()}</div>
      `;

      if (activeDetailId && detailDialog?.open) {
        renderDetailModal(activeDetailId);
      }
    };

    const toggleFav = (id) => {
      const item = data.byId.layered.get(id);
      const alreadyFav = (store.pack.layered?.favoriteIds || []).includes(id);

      if (alreadyFav) {
        store.mutate((_, p) => {
          p.layered.favoriteIds = (p.layered.favoriteIds || []).filter((x) => x !== id);
        });
        return;
      }

      const ownedSet = new Set(store.pack.equipment?.ownedIds || []);
      const wishlist = store.pack.equipment?.wishlist || {};
      const linkedArmorIds = item
        ? [...new Set(PART_DEFS.map((p) => item.parts?.[p.key]?.armorId).filter((aid) => aid && data.byId.armors.has(aid)))]
        : [];
      const toAddTarget = linkedArmorIds.filter((aid) => !ownedSet.has(aid) && !wishlist[aid]);

      const prev = structuredClone(store.state);
      store.mutate((_, p) => {
        const set = new Set(p.layered.favoriteIds || []);
        set.add(id);
        p.layered.favoriteIds = [...set];
        for (const aid of toAddTarget) {
          if (!p.equipment.ownedIds.includes(aid)) {
            p.equipment.wishlist[aid] = { priority: 'now' };
          }
        }
      });

      if (toAddTarget.length > 0) {
        ctx.toast.showUndo(`♥ お気に入り＆未所持防具 ${toAddTarget.length}部位を ★目標に追加しました`, {
          onUndo: () => store.restoreSnapshot(prev)
        });
      } else if (linkedArmorIds.length > 0) {
        ctx.toast.showSimple('♥ お気に入りに登録しました（連動防具は目標/所持済）');
      } else {
        ctx.toast.showSimple('♥ お気に入りに登録しました');
      }
    };

    const toggleWorn = (id) => {
      store.mutate((_, p) => {
        const set = new Set(p.layered.wornIds || []);
        if (set.has(id)) set.delete(id); else set.add(id);
        p.layered.wornIds = [...set];
      });
    };

    const targetArmors = (id) => {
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
        if (detailDialog?.open) detailDialog.close();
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
      ctx.toast.showUndo(`「${item.title}」の未解放防具 ${targetsToAdd.length}部位を ★目標に追加しました`, {
        onUndo: () => store.restoreSnapshot(prev)
      });
    };

    const deleteCustom = async (id) => {
      const prev = structuredClone(store.state);
      store.mutate((_, p) => {
        p.customData.layered = (p.customData.layered || []).filter((x) => x.id !== id);
        p.layered.favoriteIds = (p.layered.favoriteIds || []).filter((x) => x !== id);
        p.layered.wornIds = (p.layered.wornIds || []).filter((x) => x !== id);
        delete p.layered.imageOverrides[id];
      });
      if (detailDialog?.open) detailDialog.close();
      activeDetailId = null;
      await ctx.reloadData();
      ctx.toast.showUndo('カスタムコーデを削除しました', {
        onUndo: async () => {
          store.restoreSnapshot(prev);
          await ctx.reloadData();
        }
      });
    };

    render();
    store.subscribe(() => {
      if (document.activeElement?.id === 'lay-search-input') {
        const root = container.querySelector('#lay-grid-root');
        if (root) { root.innerHTML = renderTiles(); return; }
      }
      render();
    }, signal);

    container.addEventListener('input', (e) => {
      if (e.target.id === 'lay-search-input') {
        query = e.target.value;
        const root = container.querySelector('#lay-grid-root');
        if (root) root.innerHTML = renderTiles();
      }
    }, { signal });

    container.addEventListener('change', (e) => {
      if (e.target.id === 'lay-stage-select') {
        const st = e.target.value;
        store.mutate((_, p) => { p.profile.currentStage = st; });
        ctx.toast.showSimple(`進行度を ${stageShortById(st)} に更新しました`);
      }
    }, { signal });

    container.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-lay]');
      if (!btn) return;
      const act = btn.dataset.lay;
      const id = btn.dataset.id;

      if (act === 'open') { renderDetailModal(id); return; }
      if (act === 'fav') { toggleFav(id); return; }
      if (act === 'gender') {
        const nextGender = btn.dataset.val;
        store.mutate((_, p) => { p.profile.hunterBodyType = nextGender; });
        return;
      }
      if (act === 'mode') { filterMode = btn.dataset.val; render(); return; }
      if (act === 'toggle-craftable') { craftableOnly = !craftableOnly; render(); return; }
      if (act === 'tag') { activeTag = btn.dataset.val; render(); return; }
      if (act === 'sort') { sortMode = btn.dataset.val; render(); return; }
      if (act === 'reset') { query = ''; activeTag = 'all'; filterMode = 'all'; craftableOnly = false; render(); return; }
      if (act === 'add' || act === 'bulk') {
        const { openLayeredModal } = await import('./layeredModal.js?v=2.2.0');
        openLayeredModal(ctx, { mode: act });
      }
    }, { signal });

    if (detailDialog) {
      detailDialog.addEventListener('click', async (e) => {
        if (e.target === detailDialog) { detailDialog.close(); activeDetailId = null; return; }
        const btn = e.target.closest('button[data-ld]');
        if (!btn) return;
        const act = btn.dataset.ld;
        const id = btn.dataset.id;

        if (act === 'close') { detailDialog.close(); activeDetailId = null; return; }
        if (act === 'nav') { renderDetailModal(id); return; }
        if (act === 'fav') { toggleFav(id); return; }
        if (act === 'worn') { toggleWorn(id); return; }
        if (act === 'target-armors') { targetArmors(id); return; }
        if (act === 'pick-tag') {
          activeTag = btn.dataset.tag;
          detailDialog.close();
          activeDetailId = null;
          render();
          return;
        }
        if (act === 'del') { await deleteCustom(id); return; }
        if (act === 'img' || act === 'edit' || act === 'clone') {
          detailDialog.close();
          const { openLayeredModal } = await import('./layeredModal.js?v=2.2.0');
          openLayeredModal(ctx, { mode: act, id });
        }
      }, { signal });

      detailDialog.addEventListener('close', () => {
        activeDetailId = null;
      }, { signal });
    }
  }
};
