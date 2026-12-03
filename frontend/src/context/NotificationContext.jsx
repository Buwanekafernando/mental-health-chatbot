import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotificationManager } from "../services/notificationManager";
import NotificationContext from "./notificationStateContext";

export function NotificationProvider({ children }) {
  const manager = useMemo(() => new NotificationManager(), []);
  const [state, setState] = useState(() => manager.snapshot());
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const toastPriority = useRef(null);
  const sync = useCallback((next, showToast = false) => {
    setState(next);
    if (showToast) {
      const item = next.notifications[0];
      const currentPriority = { high: 3, medium: 2, low: 1 }[toastPriority.current] ?? 0;
      const nextPriority = { high: 3, medium: 2, low: 1 }[item?.priority] ?? 0;
      if (item && nextPriority >= currentPriority) {
        toastPriority.current = item.priority;
        setToast(item);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => { toastPriority.current = null; setToast(null); }, 8000);
      }
    }
    return next;
  }, []);
  const call = useCallback((method, ...args) => {
    const before = manager.snapshot().notifications[0]?.id;
    manager[method](...args);
    const next = manager.snapshot();
    return sync(next, Boolean(next.notifications[0]?.id && next.notifications[0].id !== before));
  }, [manager, sync]);
  const actions = useMemo(() => ({
    ingest: (event) => call("ingest", event),
    startSession: (...args) => call("startSession", ...args),
    pauseSession: (...args) => call("pauseSession", ...args),
    resumeSession: (...args) => call("resumeSession", ...args),
    finishSession: (...args) => call("finishSession", ...args),
    updateMonitoring: (...args) => call("updateMonitoring", ...args),
    updatePreferences: (...args) => call("updatePreferences", ...args),
    markRead: (...args) => call("markRead", ...args),
    markAllRead: (...args) => call("markAllRead", ...args),
    dismiss: (...args) => call("dismiss", ...args),
    snooze: (...args) => call("snooze", ...args),
    reportFeedback: (...args) => call("reportFeedback", ...args),
    reportAudio: (...args) => call("reportAudio", ...args),
    clearHistory: (...args) => call("clearHistory", ...args),
    reset: () => { window.clearTimeout(toastTimer.current); toastPriority.current = null; setToast(null); return call("reset"); },
    clearToast: () => { toastPriority.current = null; setToast(null); },
  }), [call]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const before = manager.snapshot();
      const next = manager.tick();
      sync(next, next.unreadCount > before.unreadCount || next.notifications[0]?.id !== before.notifications[0]?.id);
    }, 1000);
    return () => { window.clearInterval(timer); window.clearTimeout(toastTimer.current); };
  }, [manager, sync]);

  const value = useMemo(() => ({ ...state, toast, ...actions }), [state, toast, actions]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
