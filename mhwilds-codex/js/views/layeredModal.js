/**
 * js/views/layeredModal.js — Dynamically imported Modal for Infinite Layered Outfit Expansion
 * Supports:
 * 1. Create / Edit / Clone female layered outfit (5 parts, ◆/●/hidden, dye colors, quoted image URL, local screenshot resize)
 * 2. Quick Quoted Image URL & Source override on any built-in preset
 * 3. Bulk JSON Import (paste 10~100+ outfits from other sites) & Git Addon JSON Export
 */

import { esc, ic } from '../utils/dom.js';

const PART_DEFS = [
  { key: 'head',  label: '頭' },
  { key: 'chest', label: '胴' },
  { key: 'arms',  label: '腕' },
  { key: 'waist', label: '腰' },
  { key: 'legs',  label: '脚' }
];

const PRESET_TAGS = [
  '可愛い', 'ガーリー', 'エレガント', 'セクシー', 'カジュアル', 'ストリート', 'きれいめ', 'スポーティ',
  'リゾート', 'クール', 'ゴシック', 'アサシン', '個性派・ユニーク', 'スチームパンク',
  '重装・騎士', 'ダーク・漆黒', 'マッスル・格闘', '侍・武者', 'ワイルド・蛮族', 'フォーマル・執事', 'ガンマン・ウエスタン', '魔導・ファンタジー',
  '制服・メイド', '和風・チャイナ', '魔女・ファンタジー', '姫・騎士', 'ケモ耳・冬服', 'ミリタリー', 'サイバー・SF', 'キャラ風'
];

function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

/** Downscale user-selected screenshot file to lightweight WebP/JPEG data URL (<~45KB) */
function compressImageFile(file, maxEdge = 520) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('画像形式を解釈できませんでした'));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const c2d = canvas.getContext('2d');
        c2d.drawImage(img, 0, 0, w, h);
        try {
          const webp = canvas.toDataURL('image/webp', 0.78);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function matchArmorIdByName(name, partKey, data) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const hit = (data.armors || []).find((a) => a.part === partKey && a.name === clean);
  return hit ? hit.id : null;
}

export function openLayeredModal(ctx, { mode = 'add', id = null } = {}) {
  const dialog = document.getElementById('layered-dialog');
  if (!dialog) return;

  const { store, data, toast } = ctx;
  const existing = id ? data.byId.layered.get(id) : null;

  // --- Mode A: Quick Quoted Image & Source Override ---
  if (mode === 'img' && existing) {
    const ov = store.pack.layered?.imageOverrides?.[existing.id] || {};
    let curImg = ov.imageUrl ?? existing.imageUrl ?? '';
    let curSrcName = ov.sourceName ?? existing.sourceName ?? '';
    let curSrcUrl = ov.sourceUrl ?? existing.sourceUrl ?? '';

    const renderImgMode = () => {
      dialog.innerHTML = `
        <div class="mat-panel-head">
          <strong>引用画像・出典を設定</strong>
          <button type="button" class="icon-btn" data-lm="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
        </div>
        <form id="lm-img-form" class="mat-panel-body">
          <div style="font-size:13px;font-weight:700;">${esc(existing.title)}</div>
          <div class="layered-preview-box">
            ${curImg
              ? `<img src="${esc(curImg)}" alt="プレビュー" referrerpolicy="no-referrer" onerror="this.hidden=true">`
              : '<span class="muted" style="font-size:12px;">画像URLを入力するか、下のボタンからスクショを選択してください</span>'}
          </div>
          <label>
            <span class="ticket-label">引用画像URL（https://... または ./assets/img/...）</span>
            <input type="url" class="field-input" id="lm-img-url" name="imageUrl" value="${esc(curImg)}" placeholder="https://example.com/outfit.jpg">
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <label class="btn-outline btn-sm" style="cursor:pointer;">
              ${ic('ic-image', 15)} 端末のスクショ画像を選択（自動圧縮）
              <input type="file" accept="image/*" id="lm-img-file" hidden>
            </label>
            ${curImg ? '<button type="button" class="btn-outline btn-sm" data-lm="clear-img">画像をクリア</button>' : ''}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>
              <span class="ticket-label">引用元サイト名（任意）</span>
              <input type="text" class="field-input" name="sourceName" value="${esc(curSrcName)}" placeholder="例: Game8 / X投稿">
            </label>
            <label>
              <span class="ticket-label">引用元URL（任意）</span>
              <input type="url" class="field-input" name="sourceUrl" value="${esc(curSrcUrl)}" placeholder="https://...">
            </label>
          </div>
          <div style="display:flex;gap:8px;padding-top:4px;">
            <button type="button" class="btn-outline" style="flex:1;" data-lm="close">キャンセル</button>
            <button type="submit" class="btn-primary" style="flex:2;">保存する</button>
          </div>
        </form>
      `;
    };

    renderImgMode();
    dialog.onclick = (e) => {
      if (e.target === dialog || e.target.closest('button[data-lm="close"]')) { dialog.close(); return; }
      if (e.target.closest('button[data-lm="clear-img"]')) {
        curImg = '';
        renderImgMode();
      }
    };
    dialog.oninput = (e) => {
      if (e.target.id === 'lm-img-url') {
        curImg = e.target.value.trim();
        const box = dialog.querySelector('.layered-preview-box');
        if (box) {
          box.innerHTML = curImg
            ? `<img src="${esc(curImg)}" alt="プレビュー" referrerpolicy="no-referrer" onerror="this.hidden=true">`
            : '<span class="muted" style="font-size:12px;">画像URLを入力するか、下のボタンからスクショを選択してください</span>';
        }
      }
    };
    dialog.onchange = async (e) => {
      if (e.target.id === 'lm-img-file') {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          curImg = await compressImageFile(f);
          renderImgMode();
          toast.showSimple('画像を軽量圧縮してセットしました');
        } catch (err) {
          toast.showSimple(err.message);
        }
      }
    };
    dialog.onsubmit = async (e) => {
      if (e.target.id !== 'lm-img-form') return;
      e.preventDefault();
      const fd = new FormData(e.target);
      const imageUrl = String(fd.get('imageUrl') || curImg || '').trim();
      const sourceName = String(fd.get('sourceName') || '').trim();
      const sourceUrl = String(fd.get('sourceUrl') || '').trim();

      store.mutate((_, p) => {
        const customItem = (p.customData.layered || []).find((x) => x.id === existing.id);
        if (customItem) {
          customItem.imageUrl = imageUrl;
          customItem.sourceName = sourceName;
          customItem.sourceUrl = sourceUrl;
        }
        p.layered.imageOverrides[existing.id] = { imageUrl, sourceName, sourceUrl };
      });
      await ctx.reloadData();
      dialog.close();
      toast.showSimple('引用画像・出典を保存しました');
    };
    if (!dialog.open) dialog.showModal();
    return;
  }

  // --- Mode B: Bulk JSON Import / Export (Infinite Extension) ---
  if (mode === 'bulk') {
    const sampleJson = JSON.stringify([
      {
        title: '新しいおしゃれコーデ名',
        tags: ['可愛い', 'おしゃれ'],
        palette: ['#E89BAE', '#2C2333'],
        imageUrl: 'https://example.com/image.jpg',
        sourceName: '引用元サイト名',
        sourceUrl: 'https://example.com/article',
        memo: '組み合わせのコツや着彩メモ',
        parts: {
          head:  { name: 'ラバラヘルムα', design: 'type2', howToGet: 'ラバラ・バリナ上位', color1: '#E89BAE', color2: '#FFFFFF' },
          chest: { name: 'ラバラメイルα', design: 'type2', howToGet: 'ラバラ・バリナ上位', color1: '#E89BAE', color2: '#2C2333' },
          arms:  { name: 'ラバラアームα', design: 'type2', howToGet: 'ラバラ・バリナ上位', color1: '#E89BAE', color2: '#2C2333' },
          waist: { name: '表示なし',      design: 'hidden', howToGet: 'モデル表示OFF' },
          legs:  { name: 'ラバラグリーヴα', design: 'type2', howToGet: 'ラバラ・バリナ上位', color1: '#2C2333', color2: '#E89BAE' }
        }
      }
    ], null, 2);

    const customList = store.pack.customData?.layered || [];

    dialog.innerHTML = `
      <div class="mat-panel-head">
        <strong>コーデ一括追加 / JSON書き出し</strong>
        <button type="button" class="icon-btn" data-lm="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
      </div>
      <div class="mat-panel-body">
        <p class="muted" style="font-size:12px;">
          別サイトやSNSから見つけたコーデをJSON配列で貼り付けると、何件でもまとめて追加できます（既存のコーデは消えません）。書き出したJSONはGitの <code>data/custom/my-addon.json</code> にもそのまま反映できます。
        </p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-outline btn-sm" data-lm="fill-sample">サンプルJSONを挿入</button>
          <button type="button" class="btn-outline btn-sm" data-lm="export-custom">マイ追加コーデ書き出し (${customList.length}件)</button>
          <button type="button" class="btn-outline btn-sm" data-lm="export-all">全コーデJSON書き出し (${(data.layered || []).length}件)</button>
        </div>
        <label>
          <span class="ticket-label">追加するコーデJSON（配列 [...] または { "layered": [...] }）</span>
          <textarea class="field-textarea tnum" id="lm-bulk-json" style="min-height:170px;font-size:12px;" placeholder='[{ "title": "...", "tags": ["可愛い"], "imageUrl": "https://...", "parts": { ... } }]'></textarea>
        </label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn-outline" style="cursor:pointer;">
            JSONファイルから読込
            <input type="file" accept=".json,application/json" id="lm-bulk-file" hidden>
          </label>
          <button type="button" class="btn-primary" style="flex:1;" data-lm="bulk-import">一括追加を実行</button>
        </div>
      </div>
    `;

    dialog.onclick = async (e) => {
      if (e.target === dialog || e.target.closest('button[data-lm="close"]')) { dialog.close(); return; }
      if (e.target.closest('button[data-lm="fill-sample"]')) {
        const ta = dialog.querySelector('#lm-bulk-json');
        if (ta) ta.value = sampleJson;
        return;
      }
      if (e.target.closest('button[data-lm="export-custom"]')) {
        downloadJson('my-layered-addon.json', {
          addonId: 'my-custom',
          targetBasePackId: store.state.basePackId,
          description: 'マイ重ね着コーデ集（Git my-addon.json 還元用）',
          layered: store.pack.customData?.layered || []
        });
        toast.showSimple('マイ追加コーデをJSON書き出ししました');
        return;
      }
      if (e.target.closest('button[data-lm="export-all"]')) {
        const overrides = store.pack.layered?.imageOverrides || {};
        const exported = (data.layered || []).map((item) => {
          const ov = overrides[item.id];
          return ov ? { ...item, ...ov } : item;
        });
        downloadJson('layered-library-all.json', exported);
        toast.showSimple(`全${exported.length}件のコーデをJSON書き出ししました`);
        return;
      }
      if (e.target.closest('button[data-lm="bulk-import"]')) {
        const raw = dialog.querySelector('#lm-bulk-json')?.value || '';
        try {
          const parsed = JSON.parse(raw);
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.layered) ? parsed.layered : null);
          if (!arr || !arr.length) throw new Error('JSON配列（[...]）または { "layered": [...] } 形式で入力してください');

          const normalized = arr.map((rawItem, idx) => {
            const title = String(rawItem?.title || '').trim();
            if (!title) throw new Error(`${idx + 1}件目に title がありません`);
            const parts = {};
            for (const p of PART_DEFS) {
              const rp = rawItem.parts?.[p.key] || {};
              const pName = String(rp.name || '表示なし').trim() || '表示なし';
              parts[p.key] = {
                name: pName,
                design: ['type2', 'type1', 'hidden', 'common'].includes(rp.design) ? rp.design : (pName === '表示なし' ? 'hidden' : 'type2'),
                armorId: rp.armorId || matchArmorIdByName(pName, p.key, data),
                howToGet: String(rp.howToGet || '').trim(),
                color1: rp.color1 || rawItem.palette?.[0] || '#C8A96B',
                color2: rp.color2 || rawItem.palette?.[1] || '#2C2333'
              };
            }
            const g = ['male', 'female', 'unisex'].includes(rawItem.gender) ? rawItem.gender : 'female';
            return {
              id: String(rawItem.id || `lay_custom_${Date.now().toString(36)}_${idx}`),
              title,
              gender: g,
              tags: Array.isArray(rawItem.tags) && rawItem.tags.length ? rawItem.tags.map(String) : ['カジュアル'],
              popularity: Number(rawItem.popularity || 80),
              palette: Array.isArray(rawItem.palette) && rawItem.palette.length >= 2 ? rawItem.palette.slice(0, 2) : (g === 'male' ? ['#6B8CAE', '#23262E'] : ['#E89BAE', '#2C2333']),
              imageUrl: String(rawItem.imageUrl || '').trim(),
              sourceName: String(rawItem.sourceName || '').trim(),
              sourceUrl: String(rawItem.sourceUrl || '').trim(),
              memo: String(rawItem.memo || '').trim(),
              parts
            };
          });

          const prev = structuredClone(store.state);
          store.mutate((_, p) => {
            p.customData.layered = Array.isArray(p.customData.layered) ? p.customData.layered : [];
            for (const item of normalized) {
              const i = p.customData.layered.findIndex((x) => x.id === item.id);
              if (i >= 0) p.customData.layered[i] = item;
              else p.customData.layered.unshift(item);
            }
          });
          await ctx.reloadData();
          dialog.close();
          toast.showUndo(`${normalized.length}件のコーデを一括追加しました`, {
            onUndo: async () => {
              store.restoreSnapshot(prev);
              await ctx.reloadData();
            }
          });
        } catch (err) {
          toast.showSimple(`JSONエラー: ${err.message}`, 5000);
        }
      }
    };
    dialog.onchange = async (e) => {
      if (e.target.id === 'lm-bulk-file') {
        const f = e.target.files?.[0];
        if (!f) return;
        const ta = dialog.querySelector('#lm-bulk-json');
        if (ta) ta.value = await f.text();
        toast.showSimple('JSONファイルを読み込みました。「一括追加を実行」を押してください');
      }
    };
    dialog.onsubmit = null;
    dialog.oninput = null;
    if (!dialog.open) dialog.showModal();
    return;
  }

  // --- Mode C: Create / Edit / Clone Single Outfit ---
  const isEdit = mode === 'edit' && existing;
  const defaultGender = store.pack.profile?.hunterBodyType === 'male' ? 'male' : 'female';
  const defaultDesign = defaultGender === 'male' ? 'type1' : 'type2';
  const seed = existing ? structuredClone(existing) : {
    id: `lay_custom_${Date.now().toString(36)}`,
    title: '',
    gender: defaultGender,
    tags: defaultGender === 'male' ? ['クール', 'カジュアル'] : ['可愛い', 'ガーリー'],
    popularity: 90,
    palette: defaultGender === 'male' ? ['#6B8CAE', '#23262E'] : ['#E89BAE', '#2C2333'],
    imageUrl: '',
    sourceName: '',
    sourceUrl: '',
    memo: '',
    parts: {
      head:  { name: '', design: defaultDesign, armorId: null, howToGet: '', color1: '#C8A96B', color2: '#2C2333' },
      chest: { name: '', design: defaultDesign, armorId: null, howToGet: '', color1: '#C8A96B', color2: '#2C2333' },
      arms:  { name: '', design: defaultDesign, armorId: null, howToGet: '', color1: '#C8A96B', color2: '#2C2333' },
      waist: { name: '', design: defaultDesign, armorId: null, howToGet: '', color1: '#2C2333', color2: '#C8A96B' },
      legs:  { name: '', design: defaultDesign, armorId: null, howToGet: '', color1: '#2C2333', color2: '#C8A96B' }
    }
  };
  if (mode === 'clone' && existing) {
    seed.id = `lay_custom_${Date.now().toString(36)}`;
    seed.title = `${existing.title}（アレンジ）`;
  }

  const selectedTags = new Set(seed.tags || []);
  const extraTags = (seed.tags || []).filter((t) => !PRESET_TAGS.includes(t));
  let curImageUrl = seed.imageUrl || '';

  const armorDatalists = PART_DEFS.map((p) => `
    <datalist id="dl-armor-${p.key}">
      <option value="表示なし"></option>
      ${(data.armors || []).filter((a) => a.part === p.key).map((a) => `<option value="${esc(a.name)}"></option>`).join('')}
    </datalist>
  `).join('');

  const renderForm = () => {
    dialog.innerHTML = `
      <div class="mat-panel-head">
        <strong>${isEdit ? '重ね着コーデを編集' : '新しい重ね着コーデを追加'}</strong>
        <button type="button" class="icon-btn" data-lm="close" aria-label="閉じる">${ic('ic-x', 20)}</button>
      </div>
      ${armorDatalists}
      <form id="lm-outfit-form" class="mat-panel-body">
        <div style="display:grid;grid-template-columns:1fr 124px;gap:8px;align-items:end;">
          <label>
            <span class="ticket-label">コーデ名（必須）</span>
            <input type="text" class="field-input" name="title" value="${esc(seed.title)}" placeholder="例: 漆黒の騎士 / ラバラ春コーデ" required maxlength="60">
          </label>
          <label>
            <span class="ticket-label">タイプ</span>
            <select class="field-select" name="gender">
              <option value="female" ${(seed.gender || 'female') === 'female' ? 'selected' : ''}>女性 (T2)</option>
              <option value="male" ${seed.gender === 'male' ? 'selected' : ''}>男性 (T1)</option>
              <option value="unisex" ${seed.gender === 'unisex' ? 'selected' : ''}>男女兼用</option>
            </select>
          </label>
        </div>

        <div>
          <div class="ticket-label">テイストタグ（複数選択可）</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${PRESET_TAGS.map((t) => `
              <button type="button" class="quick-chip" data-lm="toggle-tag" data-tag="${esc(t)}" aria-pressed="${selectedTags.has(t)}">${esc(t)}</button>
            `).join('')}
          </div>
          <input type="text" class="field-input" name="extraTags" value="${esc(extraTags.join(', '))}" placeholder="自由タグを追加（カンマ区切り 例: 黒系, 鎧, 冬）" style="margin-top:6px;">
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border-control);border-radius:var(--radius-control);background:var(--bg-subtle);">
            <input type="color" name="palette0" value="${esc(seed.palette?.[0] || '#E89BAE')}" style="width:32px;height:32px;border:0;background:none;cursor:pointer;">
            <span style="font-size:12px;font-weight:700;">メイン着彩</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border-control);border-radius:var(--radius-control);background:var(--bg-subtle);">
            <input type="color" name="palette1" value="${esc(seed.palette?.[1] || '#2C2333')}" style="width:32px;height:32px;border:0;background:none;cursor:pointer;">
            <span style="font-size:12px;font-weight:700;">サブ着彩</span>
          </label>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--border-hairline);border-radius:var(--radius-control);background:var(--bg-surface);">
          <div class="ticket-label" style="margin:0;">引用画像・出典（任意）</div>
          <input type="url" class="field-input" id="lm-form-img-url" name="imageUrl" value="${esc(curImageUrl)}" placeholder="引用画像URL (https://... または ./assets/img/...)">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label class="btn-outline btn-sm" style="cursor:pointer;">
              ${ic('ic-image', 15)} 端末のスクショを選択
              <input type="file" accept="image/*" id="lm-form-img-file" hidden>
            </label>
            <span class="muted" style="font-size:11px;">${curImageUrl ? '✓ 画像セット済' : '未設定時は着彩プレート表示'}</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <input type="text" class="field-input" name="sourceName" value="${esc(seed.sourceName || '')}" placeholder="引用元サイト名">
            <input type="url" class="field-input" name="sourceUrl" value="${esc(seed.sourceUrl || '')}" placeholder="引用元URL (https://...)">
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="ticket-label" style="margin:0;">着用装備（5部位・既存防具名を入力すると狩場と自動連動）</div>
          ${PART_DEFS.map((p) => {
            const pt = seed.parts?.[p.key] || { name: '', design: defaultDesign, howToGet: '' };
            return `
              <div style="display:grid;grid-template-columns:34px 1fr 110px;gap:6px;align-items:center;">
                <strong style="font-size:12px;text-align:center;">${p.label}</strong>
                <input type="text" class="field-input" name="part_${p.key}_name" list="dl-armor-${p.key}" value="${esc(pt.name || '')}" placeholder="${p.label}装備名（空欄=表示なし）">
                <select class="field-select" name="part_${p.key}_design" style="padding:4px 6px;font-size:12px;">
                  <option value="type2" ${pt.design === 'type2' ? 'selected' : ''}>◆ タイプ2</option>
                  <option value="type1" ${pt.design === 'type1' ? 'selected' : ''}>● タイプ1</option>
                  <option value="hidden" ${pt.design === 'hidden' ? 'selected' : ''}>表示なし</option>
                  <option value="common" ${pt.design === 'common' ? 'selected' : ''}>共通</option>
                </select>
              </div>
              <input type="text" class="field-input" name="part_${p.key}_how" value="${esc(pt.howToGet || '')}" placeholder="${p.label}の入手メモ（任意：例 ラバラ・バリナ上位 / 春イベ）" style="min-height:34px;font-size:12px;margin-left:40px;width:calc(100% - 40px);">
            `;
          }).join('')}
        </div>

        <label>
          <span class="ticket-label">おしゃれポイント・着彩メモ（任意）</span>
          <textarea class="field-textarea" name="memo" placeholder="例: 腕をタイプ1にすると重厚感UP、腰は非表示でスッキリ見せなど">${esc(seed.memo || '')}</textarea>
        </label>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-outline" style="flex:1;" data-lm="close">キャンセル</button>
          <button type="submit" class="btn-primary" style="flex:2;">${isEdit ? '変更を保存' : 'ライブラリに追加'}</button>
        </div>
      </form>
    `;
  };

  renderForm();

  dialog.onclick = (e) => {
    if (e.target === dialog || e.target.closest('button[data-lm="close"]')) { dialog.close(); return; }
    const tagBtn = e.target.closest('button[data-lm="toggle-tag"]');
    if (tagBtn) {
      const t = tagBtn.dataset.tag;
      if (selectedTags.has(t)) selectedTags.delete(t); else selectedTags.add(t);
      tagBtn.setAttribute('aria-pressed', String(selectedTags.has(t)));
    }
  };
  dialog.oninput = (e) => {
    if (e.target.id === 'lm-form-img-url') curImageUrl = e.target.value.trim();
  };
  dialog.onchange = async (e) => {
    if (e.target.id === 'lm-form-img-file') {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        curImageUrl = await compressImageFile(f);
        const inp = dialog.querySelector('#lm-form-img-url');
        if (inp) inp.value = curImageUrl;
        toast.showSimple('スクショ画像を軽量圧縮してセットしました');
      } catch (err) {
        toast.showSimple(err.message);
      }
    }
  };
  dialog.onsubmit = async (e) => {
    if (e.target.id !== 'lm-outfit-form') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;

    const gender = ['female', 'male', 'unisex'].includes(String(fd.get('gender'))) ? String(fd.get('gender')) : 'female';
    const p0 = String(fd.get('palette0') || '#E89BAE');
    const p1 = String(fd.get('palette1') || '#2C2333');
    const extra = String(fd.get('extraTags') || '')
      .split(/[,、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = [...new Set([...selectedTags, ...extra])];
    if (!tags.length) tags.push('カジュアル');

    const parts = {};
    for (const p of PART_DEFS) {
      const rawName = String(fd.get(`part_${p.key}_name`) || '').trim();
      const rawDesign = String(fd.get(`part_${p.key}_design`) || (gender === 'male' ? 'type1' : 'type2'));
      const isHidden = !rawName || rawName === '表示なし' || rawDesign === 'hidden';
      const finalName = isHidden ? '表示なし' : rawName;
      parts[p.key] = {
        name: finalName,
        design: isHidden ? 'hidden' : rawDesign,
        armorId: isHidden ? null : matchArmorIdByName(finalName, p.key, data),
        howToGet: String(fd.get(`part_${p.key}_how`) || (isHidden ? '見た目設定でモデル表示OFF' : '')).trim(),
        color1: p0,
        color2: p1
      };
    }

    const outfit = {
      id: seed.id,
      title,
      gender,
      tags,
      popularity: isEdit ? (seed.popularity || 90) : 95,
      palette: [p0, p1],
      imageUrl: String(fd.get('imageUrl') || curImageUrl || '').trim(),
      sourceName: String(fd.get('sourceName') || '').trim(),
      sourceUrl: String(fd.get('sourceUrl') || '').trim(),
      memo: String(fd.get('memo') || '').trim(),
      parts
    };

    store.mutate((_, p) => {
      p.customData.layered = Array.isArray(p.customData.layered) ? p.customData.layered : [];
      const idx = p.customData.layered.findIndex((x) => x.id === outfit.id);
      if (idx >= 0) p.customData.layered[idx] = outfit;
      else p.customData.layered.unshift(outfit);
      delete p.layered.imageOverrides[outfit.id];
    });

    await ctx.reloadData();
    dialog.close();
    toast.showSimple(isEdit ? `「${outfit.title}」を更新しました` : `「${outfit.title}」をライブラリに追加しました`);
  };

  if (!dialog.open) dialog.showModal();
}
