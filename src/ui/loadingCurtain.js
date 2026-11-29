/**
 * Warm Watercolor First-Entry Loading Curtain (`src/ui/loadingCurtain.js`).
 * Smoothly covers initial procedural-to-GLB hot-swap pop-in while tracking real
 * GLB asset loading progress, with a guaranteed safety timeout so it never hangs.
 */
export function createLoadingCurtain({ maxWaitMs = 5200 } = {}) {
  const el = document.getElementById('loading-curtain');
  const fillEl = document.getElementById('loading-progress-fill');
  const statusEl = document.getElementById('loading-status-text');

  let total = 0;
  let completed = 0;
  let dismissed = false;
  let allRegistered = false;
  let onDoneCallbacks = [];

  function setProgress(pct, label) {
    if (fillEl) fillEl.style.width = `${Math.max(8, Math.min(100, Math.round(pct)))}%`;
    if (statusEl && label) statusEl.textContent = label;
  }

  function finish() {
    if (dismissed) return;
    dismissed = true;
    setProgress(100, '静水泻湖已准备就绪，欢迎回家！');
    if (el) {
      window.setTimeout(() => {
        el.classList.add('is-fading');
        window.setTimeout(() => {
          el.classList.add('hidden');
        }, 420);
      }, 160);
    }
    const cbs = onDoneCallbacks;
    onDoneCallbacks = [];
    for (const fn of cbs) {
      try {
        fn();
      } catch (_) {}
    }
  }

  function checkReady() {
    if (dismissed) return;
    if (total > 0) {
      const ratio = completed / total;
      const pct = 12 + ratio * 86;
      const msg =
        ratio < 0.35
          ? '正在铺展海风草地与渔村小屋...'
          : ratio < 0.72
            ? '正在迎接小镇邻居与陪伴小狗...'
            : '正在停靠手绘木划艇与码头提灯...';
      setProgress(pct, msg);
    }
    if (allRegistered && completed >= total) {
      finish();
    }
  }

  const safetyTimer = window.setTimeout(() => {
    finish();
  }, maxWaitMs);

  return {
    track(promise) {
      if (dismissed) return promise;
      total += 1;
      return Promise.resolve(promise).finally(() => {
        completed += 1;
        checkReady();
      });
    },

    markAllQueued() {
      allRegistered = true;
      checkReady();
    },

    finishNow() {
      window.clearTimeout(safetyTimer);
      finish();
    },

    onReady(fn) {
      if (dismissed) {
        fn();
      } else {
        onDoneCallbacks.push(fn);
      }
    },

    isVisible: () => !dismissed,
  };
}
