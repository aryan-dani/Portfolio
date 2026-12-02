import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

const ToastContext = createContext();

export function ToastProvider({ children }) {
  const [activeToast, setActiveToast] = useState(null);
  const queueRef = useRef([]);
  const activeTimerRef = useRef(0);
  const gapTimerRef = useRef(0);
  const activeToastRef = useRef(null);
  const recentKeysRef = useRef(new Map());
  // useRef keeps the counter scoped to the provider instance (not a module global),
  // which is safer for testing and avoids counter drift on re-mounts.
  const counterRef = useRef(0);

  activeToastRef.current = activeToast;

  const scheduleNext = useCallback(() => {
    clearTimeout(gapTimerRef.current);
    if (activeToastRef.current || queueRef.current.length === 0) return;

    const introPlaying =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("intro-v2-playing");
    const delay = introPlaying ? 1400 : 340;

    gapTimerRef.current = window.setTimeout(() => {
      if (activeToastRef.current || queueRef.current.length === 0) return;
      if (
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("intro-v2-playing")
      ) {
        scheduleNext();
        return;
      }

      const next = queueRef.current.shift();
      setActiveToast(next);

      clearTimeout(activeTimerRef.current);
      activeTimerRef.current = window.setTimeout(() => {
        setActiveToast((curr) => (curr?.id === next.id ? null : curr));
        activeToastRef.current = null;
        scheduleNext();
      }, next.duration);
    }, delay);
  }, []);

  const removeToast = useCallback(
    (id) => {
      if (id && queueRef.current.some((t) => t.id === id)) {
        queueRef.current = queueRef.current.filter((t) => t.id !== id);
        return;
      }
      clearTimeout(activeTimerRef.current);
      activeToastRef.current = null;
      setActiveToast(null);
      scheduleNext();
    },
    [scheduleNext],
  );

  const addToast = useCallback(
    (message, type = "info", options = {}) => {
      const title = options.title || getDefaultTitle(type);
      const dedupeKey = `${type}:${title}:${message}`;
      const now = Date.now();
      const prevAt = recentKeysRef.current.get(dedupeKey) || 0;
      if (now - prevAt < 2800) return null;
      recentKeysRef.current.set(dedupeKey, now);

      const id = ++counterRef.current;
      const toast = {
        id,
        message,
        type,
        title,
        duration: options.duration || 4000,
      };

      const introPlaying =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("intro-v2-playing");

      if (!activeToastRef.current && queueRef.current.length === 0 && !introPlaying) {
        activeToastRef.current = toast;
        setActiveToast(toast);
        clearTimeout(activeTimerRef.current);
        activeTimerRef.current = window.setTimeout(() => {
          setActiveToast((curr) => (curr?.id === id ? null : curr));
          activeToastRef.current = null;
          scheduleNext();
        }, toast.duration);
      } else {
        // Keep queue tidy so bursts never pile up indefinitely
        if (queueRef.current.length >= 4) queueRef.current.shift();
        queueRef.current.push(toast);
        scheduleNext();
      }

      return id;
    },
    [scheduleNext],
  );

  useEffect(() => {
    return () => {
      clearTimeout(activeTimerRef.current);
      clearTimeout(gapTimerRef.current);
    };
  }, []);

  // Alias for backward compatibility
  const showToast = addToast;
  const toasts = activeToast ? [activeToast] : [];

  return (
    <ToastContext.Provider value={{ toasts, addToast, showToast, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </ToastContext.Provider>
  );
}

function getDefaultTitle(type) {
  const titles = {
    info: "Info",
    success: "Success",
    warning: "Warning",
    error: "Error",
  };
  return titles[type] || "Notification";
}

function ToastContainer({ toasts, removeToast }) {
  return (
    <div className="toast-container">
      <AnimatePresence>
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            toast={toast}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function Toast({ toast, onClose }) {
  const icons = {
    info: "💡",
    success: "✅",
    warning: "⚠️",
    error: "❌",
  };

  return (
    <motion.div
      className={`toast toast--${toast.type}`}
      role="alert"
      initial={{ opacity: 0, y: -32, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -16, scale: 0.9 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <span className="toast__icon">{icons[toast.type]}</span>
      <div className="toast__content">
        <strong className="toast__title">{toast.title}</strong>
        <p className="toast__message">{toast.message}</p>
      </div>
      <button className="toast__close" onClick={onClose} aria-label="Close">
        ×
      </button>
    </motion.div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
