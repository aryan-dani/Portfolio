import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Locks body scroll, traps Tab focus inside the open dialog, restores focus
 * on close, and adds Escape key dismissal.
 *
 * @param {boolean} isOpen  - Whether the modal is currently open.
 * @param {function} onClose - Callback to close the modal (called on Escape).
 */
export function useModalLock(isOpen, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Body + Lenis scroll lock (supports nested overlays)
  useEffect(() => {
    if (!isOpen) return undefined;

    const html = document.documentElement;
    const body = document.body;
    const lenis = window.__portfolioLenis;
    const lockAttr = "data-modal-lock-count";
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const currentCount = Number.parseInt(html.getAttribute(lockAttr) || "0", 10);
    const nextCount = currentCount + 1;

    html.setAttribute(lockAttr, String(nextCount));

    if (nextCount === 1) {
      body.style.overflow = "hidden";
      html.style.overflow = "hidden";
      html.classList.add("lenis-stopped", "portfolio-modal-open");
      lenis?.stop?.();
    }

    return () => {
      const countNow = Number.parseInt(html.getAttribute(lockAttr) || "1", 10);
      const reducedCount = Math.max(0, countNow - 1);

      if (reducedCount === 0) {
        html.removeAttribute(lockAttr);
        body.style.overflow = "";
        html.style.overflow = "";
        html.classList.remove("lenis-stopped", "portfolio-modal-open");
        window.__portfolioLenis?.start?.();
      } else {
        html.setAttribute(lockAttr, String(reducedCount));
      }

      if (prevFocus && document.contains(prevFocus)) {
        prevFocus.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  // Escape dismiss + light Tab trap on top-most [role="dialog"][aria-modal="true"]
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;

      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      const topDialog = dialogs[dialogs.length - 1];
      if (!topDialog) return;

      const focusable = [...topDialog.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && (!topDialog.contains(document.activeElement) || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!topDialog.contains(document.activeElement) || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);
}
