function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const LENIS_READY_EVENT = "portfolio-lenis-ready";

/** Current scroll offset, accounting for Lenis virtual scroll. */
export function getPortfolioScrollY() {
  if (typeof window === "undefined") return 0;
  const lenisScroll = window.__portfolioLenis?.scroll;
  if (typeof lenisScroll === "number") return Math.max(0, lenisScroll);
  return Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
}

/** Subscribe to scroll updates, upgrading automatically when Lenis initializes. */
export function subscribePortfolioScroll(handler) {
  if (typeof window === "undefined") return () => {};

  let activeLenis = window.__portfolioLenis;
  if (activeLenis) {
    activeLenis.on("scroll", handler);
    return () => activeLenis.off("scroll", handler);
  }

  let listeningWindow = true;
  window.addEventListener("scroll", handler, { passive: true });

  const onLenisReady = () => {
    const nextLenis = window.__portfolioLenis;
    if (!nextLenis || nextLenis === activeLenis) return;
    if (listeningWindow) {
      window.removeEventListener("scroll", handler);
      listeningWindow = false;
    }
    activeLenis = nextLenis;
    activeLenis.on("scroll", handler);
  };

  window.addEventListener(LENIS_READY_EVENT, onLenisReady, { once: true });

  return () => {
    window.removeEventListener(LENIS_READY_EVENT, onLenisReady);
    if (listeningWindow) {
      window.removeEventListener("scroll", handler);
    }
    if (activeLenis) {
      activeLenis.off("scroll", handler);
    }
  };
}

export function smoothScrollTo(top = 0) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    // Lenis sometimes skips onComplete when already near the target.
    const failSafe = window.setTimeout(done, 1200);

    if (window.__portfolioLenis) {
      window.__portfolioLenis.scrollTo(top, {
        duration: 0.68,
        onComplete: () => {
          window.clearTimeout(failSafe);
          done();
        },
      });
      return;
    }

    const startY = window.scrollY || document.documentElement.scrollTop || 0;
    const distance = top - startY;
    const duration = 520; // Faster native fallback for snappier feel
    let startTime = null;

    if (distance === 0) {
      window.clearTimeout(failSafe);
      done();
      return;
    }

    function step(currentTime) {
      if (!startTime) startTime = currentTime;
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      const easedProgress = easeInOutCubic(progress);
      const nextY = startY + distance * easedProgress;

      window.scrollTo(0, nextY);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        window.scrollTo(0, top);
        window.clearTimeout(failSafe);
        done();
      }
    }

    requestAnimationFrame(step);
  });
}

export function smoothScrollToTop() {
  return smoothScrollTo(0);
}

export function scrollToTopImmediate() {
  if (typeof window === "undefined") return;
  if (window.__portfolioLenis) {
    window.__portfolioLenis.scrollTo(0, { immediate: true });
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}
