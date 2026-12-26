/**
 * js/components/toast.js — Native popover="manual" Top-Layer 2-action Undo Toast
 * Re-elevates above open <dialog> by closing & re-showing; falls back gracefully.
 */

import { esc } from '../utils/dom.js';

export class ToastManager {
  constructor(el) {
    this.el = el;
    this.timer = null;
    this.paused = false;
    this.onPrimary = null;
    this.onSecondary = null;

    this.el.addEventListener('pointerenter', () => this._pause());
    this.el.addEventListener('pointerleave', () => this._resume());
    this.el.addEventListener('touchstart', () => this._pause(), { passive: true });
    this.el.addEventListener('touchend', () => this._resume(), { passive: true });
    this.el.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-toast-act]');
      if (!btn) return;
      const act = btn.dataset.toastAct;
      this.hide();
      if (act === 'primary' && this.onPrimary) this.onPrimary();
      if (act === 'secondary' && this.onSecondary) this.onSecondary();
    });
  }

  _openPopover() {
    if (typeof this.el.showPopover === 'function') {
      try {
        if (this.el.matches(':popover-open')) this.el.hidePopover();
        this.el.showPopover();
        return;
      } catch {}
    }
    this.el.classList.add('is-open');
  }

  hide() {
    clearTimeout(this.timer);
    this.timer = null;
    if (typeof this.el.hidePopover === 'function') {
      try {
        if (this.el.matches(':popover-open')) this.el.hidePopover();
      } catch {}
    }
    this.el.classList.remove('is-open');
  }

  _schedule(ms = 6000) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.paused) this.hide();
    }, ms);
  }

  _pause() {
    this.paused = true;
    clearTimeout(this.timer);
  }

  _resume() {
    this.paused = false;
    this._schedule(3500);
  }

  showSimple(msg, ms = 3200) {
    this.onPrimary = null;
    this.onSecondary = null;
    this.el.innerHTML = `<div class="undo-toast-msg" style="margin-bottom:0">${esc(msg)}</div>`;
    this._openPopover();
    this._schedule(ms);
  }

  showUndo(msg, { onUndo, altLabel = null, onAlt = null, duration = 6000 } = {}) {
    this.onPrimary = onUndo;
    this.onSecondary = onAlt;
    const altHtml = altLabel && onAlt
      ? `<button type="button" class="btn-outline" data-toast-act="secondary">${esc(altLabel)}</button>`
      : '';
    this.el.innerHTML = `
      <div class="undo-toast-msg">${esc(msg)}</div>
      <div class="undo-toast-actions">
        <button type="button" class="btn-primary" data-toast-act="primary">元に戻す</button>
        ${altHtml}
      </div>
    `;
    this._openPopover();
    this._schedule(duration);
  }
}
