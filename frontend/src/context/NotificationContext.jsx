import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotificationManager } from "../services/notificationManager";
import { AudioAlertService } from "../services/audioAlertService";
import NotificationContext from "./notificationStateContext";

export function NotificationProvider({ children }) {
  const manager = useMemo(() => new NotificationManager(), []);
  const audioService = useMemo(() => new AudioAlertService(), []);
  const [state, setState] = useState(() => manager.snapshot());
  const [toast, setToast] = useState(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioStatus, setAudioStatus] = useState("not-enabled");
  const [audioPlayedCount, setAudioPlayedCount] = useState(0);
  const audioEnabledRef = useRef(false);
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
  const enableAudio = useCallback(async () => {
    try {
      await audioService.enable();
      audioEnabledRef.current = true;
      setAudioEnabled(true); setAudioStatus("ready");
      return true;
    } catch (error) {
      audioEnabledRef.current = false;
      setAudioEnabled(false); setAudioStatus(error instanceof Error ? error.message : "Audio output is unavailable.");
      return false;
    }
  }, [audioService]);
  const disableAudio = useCallback(() => {
    audioEnabledRef.current = false; audioService.disable();
    setAudioEnabled(false); setAudioStatus("disabled");
  }, [audioService]);
  const setAudioVolume = useCallback((value) => {
    const next = Math.min(0.3, Math.max(0, Number(value)));
    audioService.setVolume(next);
    return call("updatePreferences", { audioVolume: next });
  }, [audioService, call]);
  const playDrowsinessAudio = useCallback(async (eventId) => {
    const preferences = manager.preferences;
    if (!audioEnabledRef.current || !preferences.enabled || !preferences.drowsiness || !preferences.drowsinessAudioAllowed) return false;
    const played = await audioService.play(eventId, { kind: "drowsiness" });
    if (played) setAudioPlayedCount((count) => count + 1);
    return played;
  }, [audioService, manager]);
  const playTimerAudio = useCallback(async (eventId) => {
    const preferences = manager.preferences;
    if (!audioEnabledRef.current || !preferences.enabled || !preferences.timerSoundsAllowed) return false;
    const played = await audioService.playTimer(eventId);
    if (played) setAudioPlayedCount((count) => count + 1);
    return played;
  }, [audioService, manager]);
  const playTestSound = useCallback(async () => {
    if (!audioEnabledRef.current && !(await enableAudio())) return false;
    const played = await audioService.play(`audio-test-${Date.now()}`, { force: true, kind: "test" });
    setAudioStatus(played ? "Test sound played." : "Test sound could not be played.");
    return played;
  }, [audioService, enableAudio]);
  const stopDrowsinessAudio = useCallback(() => audioService.stopDrowsiness(), [audioService]);
  const actions = useMemo(() => ({
    ingest: (event) => call("ingest", event),
    startSession: (...args) => call("startSession", ...args),
    pauseSession: (...args) => call("pauseSession", ...args),
    resumeSession: (...args) => call("resumeSession", ...args),
    finishSession: (...args) => call("finishSession", ...args),
    updateMonitoring: (...args) => call("updateMonitoring", ...args),
    updatePreferences: (values = {}) => { if ("audioVolume" in values) audioService.setVolume(Number(values.audioVolume)); return call("updatePreferences", values); },
    markRead: (...args) => call("markRead", ...args),
    markAllRead: (...args) => call("markAllRead", ...args),
    dismiss: (...args) => call("dismiss", ...args),
    snooze: (...args) => call("snooze", ...args),
    reportFeedback: (...args) => call("reportFeedback", ...args),
    reportAudio: (...args) => call("reportAudio", ...args),
    clearHistory: (...args) => call("clearHistory", ...args),
    reset: () => { window.clearTimeout(toastTimer.current); toastPriority.current = null; setToast(null); audioEnabledRef.current = false; audioService.disable(); setAudioEnabled(false); setAudioPlayedCount(0); return call("reset"); },
    clearToast: () => { toastPriority.current = null; setToast(null); },
    enableAudio, disableAudio, playDrowsinessAudio, playTimerAudio, playTestSound, setAudioVolume, stopDrowsinessAudio,
  }), [audioService, call, disableAudio, enableAudio, playDrowsinessAudio, playTestSound, playTimerAudio, setAudioVolume, stopDrowsinessAudio]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const before = manager.snapshot();
      const next = manager.tick();
      sync(next, next.unreadCount > before.unreadCount || next.notifications[0]?.id !== before.notifications[0]?.id);
    }, 1000);
    return () => { window.clearInterval(timer); window.clearTimeout(toastTimer.current); };
  }, [manager, sync]);
  useEffect(() => () => { audioEnabledRef.current = false; audioService.close(); }, [audioService]);

  const value = useMemo(() => ({ ...state, toast, audioEnabled, audioStatus, audioPlayedCount, ...actions }), [state, toast, audioEnabled, audioStatus, audioPlayedCount, actions]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
