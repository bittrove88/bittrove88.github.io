/**
 * js/utils/sheetSwipe.js — Native-feel mobile swipe-down-to-close for <dialog class="sheet-dialog">
 * - Works on both the top grabber/header AND inside scroll body when scrolled to top (scrollTop <= 2)
 * - Never blocks upward scrolling or mid-list downward scrolling on iOS Safari
 */

export function attachSheetSwipeToClose(dialog) {
  if (!dialog || dialog.dataset.swipeBound === '1') return;
  dialog.dataset.swipeBound = '1';

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let lastDy = 0;
  let dragging = false;
  let decided = false;
  let fromHeader = false;
  let scrollEl = null;
  let closeTimer = null;

  const resetTransform = () => {
    clearTimeout(closeTimer);
    closeTimer = null;
    dialog.style.transition = '';
    dialog.style.transform = '';
  };

  dialog.addEventListener('close', resetTransform);

  dialog.addEventListener('touchstart', (e) => {
    if (!dialog.open || window.innerWidth >= 768 || e.touches.length !== 1) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select')) return;

    clearTimeout(closeTimer);
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    startTime = Date.now();
    lastDy = 0;
    dragging = false;
    decided = false;

    scrollEl = dialog.querySelector('.sheet-scroll-body, .mat-panel-body');
    const inHeader = Boolean(t && t.closest && t.closest('.mat-panel-head'));
    const nearTopEdge = (touch.clientY - dialog.getBoundingClientRect().top) <= 28;
    fromHeader = inHeader || nearTopEdge;

    // If touch started in scrollable content that is already scrolled down, skip swipe tracking immediately
    if (!fromHeader && scrollEl && scrollEl.scrollTop > 2) {
      decided = true;
    }
  }, { passive: true });

  dialog.addEventListener('touchmove', (e) => {
    if (!dialog.open || window.innerWidth >= 768 || e.touches.length !== 1) return;
    if (decided && !dragging) return;

    const touch = e.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;

    if (!decided) {
      // Wait for small movement threshold before locking gesture direction
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;

      const isDownward = dy > 0 && dy > Math.abs(dx) * 1.15;
      const atScrollTop = !scrollEl || scrollEl.scrollTop <= 2;

      if (isDownward && (fromHeader || atScrollTop)) {
        dragging = true;
        decided = true;
        dialog.style.transition = 'none';
      } else {
        dragging = false;
        decided = true;
        return;
      }
    }

    if (dragging) {
      e.preventDefault();
      lastDy = Math.max(0, dy);
      dialog.style.transform = `translateY(${lastDy}px)`;
    }
  }, { passive: false });

  const finishDrag = () => {
    if (!dragging) return;
    dragging = false;
    decided = false;

    const elapsed = Math.max(1, Date.now() - startTime);
    const velocity = lastDy / elapsed; // px/ms
    const shouldClose = lastDy >= 90 || (lastDy >= 45 && velocity >= 0.45);

    if (shouldClose) {
      dialog.style.transition = 'transform 180ms ease-out';
      dialog.style.transform = 'translateY(100%)';
      closeTimer = setTimeout(() => {
        if (dialog.open) dialog.close();
        resetTransform();
      }, 185);
    } else {
      dialog.style.transition = 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      dialog.style.transform = 'translateY(0px)';
      closeTimer = setTimeout(resetTransform, 220);
    }
  };

  dialog.addEventListener('touchend', finishDrag, { passive: true });
  dialog.addEventListener('touchcancel', finishDrag, { passive: true });
}

export function initAllSheetSwipes() {
  document.querySelectorAll('dialog.sheet-dialog').forEach((d) => attachSheetSwipeToClose(d));
}
