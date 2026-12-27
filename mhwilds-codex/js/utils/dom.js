/**
 * js/utils/dom.js — XSS-safe HTML helpers & dual-weight icon builders
 */

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(val) {
  return String(val ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
}

export function ic(id, size = 18, extraCls = '') {
  const cls = `ic ic-${size}${extraCls ? ' ' + extraCls : ''}`;
  return `<svg class="${cls}" width="${size}" height="${size}" aria-hidden="true"><use href="#${esc(id)}"/></svg>`;
}

const ELEM_LABELS = { fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍' };

export function elemLabel(type) {
  return ELEM_LABELS[type] || '';
}

export function elemIcon(type, size = 14) {
  if (!type || !ELEM_LABELS[type]) return '';
  return ic(`ic-elem-${type}`, size, `ic-elem ic-elem-${type} ic-elem-adaptive`);
}

const SHARP_ORDER = ['red', 'orange', 'yellow', 'green', 'blue', 'white', 'purple'];
const SHARP_JP = { red: '赤', orange: '橙', yellow: '黄', green: '緑', blue: '青', white: '白', purple: '紫' };
const SHARP_WIDTHS = {
  red:    [20],
  orange: [16, 18],
  yellow: [14, 14, 20],
  green:  [12, 12, 16, 22],
  blue:   [10, 10, 14, 20, 22],
  white:  [8, 10, 12, 18, 22, 18],
  purple: [8, 8, 12, 16, 20, 18, 14]
};

export function sharpnessBar(sharpness, spec) {
  if (!sharpness?.color) {
    const tag = spec?.tag ? esc(spec.tag) : 'ガンナー';
    return `<span class="pill tnum">${tag}</span>`;
  }
  const col = sharpness.color;
  const widths = SHARP_WIDTHS[col] || SHARP_WIDTHS.green;
  const segs = widths.map((w, i) =>
    `<span class="sharp-seg" style="width:${w}%;background:var(--sharp-${SHARP_ORDER[i]})"></span>`
  ).join('');
  const specBadge = spec?.tag ? `<span class="pill">${esc(spec.tag)}</span>` : '';
  return `<span class="sharp-wrap">${specBadge}<span class="sharp-bar" aria-label="斬れ味 ${esc(SHARP_JP[col] || '')}">${segs}</span><span class="sharp-lbl tnum">${esc(SHARP_JP[col] || '')}</span></span>`;
}

export function fmtSlots(slots) {
  if (!Array.isArray(slots)) return '---';
  return slots.map((s) => (s > 0 ? `[${s}]` : '-')).join('');
}

export function weaknessMark(val) {
  if (val >= 3) return '◎';
  if (val === 2) return '○';
  if (val === 1) return '△';
  return '×';
}
