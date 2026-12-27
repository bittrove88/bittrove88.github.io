/**
 * js/router.js — Hash router with automatic AbortController cleanup,
 * per-view scroll & accordion state preservation, and keyboard shortcuts.
 */

export class Router {
  constructor(mountEl, routes, getCtx) {
    this.mountEl = mountEl;
    this.routes = new Map(routes.map((r) => [r.id, r]));
    this.getCtx = getCtx;
    this.currentId = null;
    this.currentParam = null;
    this.currentController = null;
    this.currentCleanup = null;
    this.scrollMemory = new Map();
    this.expandedMemory = new Map(); // routeId -> Set<string>
  }

  getExpandedSet(key) {
    if (!this.expandedMemory.has(key)) this.expandedMemory.set(key, new Set());
    return this.expandedMemory.get(key);
  }

  parseHash() {
    const raw = (location.hash || '#hub').replace(/^#\/?/, '');
    const [routePart, queryPart] = raw.split('?');
    const [id, param] = routePart.split('/');
    const params = new URLSearchParams(queryPart || '');
    return { id: this.routes.has(id) ? id : 'hub', param: param || null, params };
  }

  navigate(id, { param = null, query = null } = {}) {
    let hash = `#${id}`;
    if (param) hash += `/${encodeURIComponent(param)}`;
    if (query) {
      const qs = new URLSearchParams(query).toString();
      if (qs) hash += `?${qs}`;
    }
    if (location.hash === hash) {
      this.renderCurrent();
    } else {
      location.hash = hash;
    }
  }

  start() {
    window.addEventListener('hashchange', () => this.renderCurrent());
    document.addEventListener('keydown', (e) => this._onKeydown(e));
    this.renderCurrent();
  }

  _onKeydown(e) {
    const tag = document.activeElement?.tagName;
    const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;

    if (e.key === 'Escape') {
      const openDialog = document.querySelector('dialog[open]');
      if (openDialog) { openDialog.close(); return; }
      const search = document.querySelector('.search-input');
      if (search && search.value) {
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }

    // Ctrl/Cmd+Z: NEVER intercept while typing in input/textarea
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (isEditing) return;
      const ctx = this.getCtx();
      if (ctx.store.undoLast()) {
        e.preventDefault();
        ctx.toast.showSimple('直前の操作を元に戻しました');
      }
      return;
    }

    if (isEditing) return;

    if (e.key === '/') {
      const search = document.querySelector('.search-input');
      if (search) { e.preventDefault(); search.focus(); }
      return;
    }

    const numRoutes = ['hub', 'progress', 'equipment', 'layered', 'monsters'];
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < numRoutes.length && !e.ctrlKey && !e.metaKey && !e.altKey) {
      this.navigate(numRoutes[idx]);
    }
  }

  async renderCurrent() {
    // Save previous scroll
    if (this.currentId) {
      this.scrollMemory.set(`${this.currentId}/${this.currentParam || ''}`, window.scrollY);
    }

    // Close any open modal dialogs before switching views (prevents stale dialogs with aborted listeners)
    document.querySelectorAll('dialog[open]').forEach((d) => {
      try { d.close(); } catch {}
    });

    // Abort previous view listeners & subscriptions (zero leak guarantee)
    if (this.currentController) this.currentController.abort();
    if (typeof this.currentCleanup === 'function') {
      try { this.currentCleanup(); } catch {}
    }

    const { id, param, params } = this.parseHash();
    this.currentId = id;
    this.currentParam = param;
    this.currentController = new AbortController();
    this.currentCleanup = null;

    const route = this.routes.get(id);
    const ctx = {
      ...this.getCtx(),
      router: this,
      param,
      params,
      signal: this.currentController.signal,
      expanded: this.getExpandedSet(id)
    };

    // Update nav active states & header title
    document.querySelectorAll('[data-route]').forEach((btn) => {
      const active = btn.dataset.route === id;
      btn.setAttribute('aria-current', active ? 'page' : 'false');
      btn.classList.toggle('is-active', active);
    });
    const mTitle = document.getElementById('mobile-header-title');
    if (mTitle) mTitle.textContent = route.label;

    const cleanup = await route.mount(this.mountEl, ctx);
    if (typeof cleanup === 'function') this.currentCleanup = cleanup;

    const savedY = this.scrollMemory.get(`${id}/${param || ''}`);
    if (typeof savedY === 'number' && !param) {
      requestAnimationFrame(() => window.scrollTo(0, savedY));
    } else {
      window.scrollTo(0, 0);
    }
  }
}
