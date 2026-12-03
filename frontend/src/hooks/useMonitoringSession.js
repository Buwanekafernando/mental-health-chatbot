import { useCallback, useEffect, useRef, useState } from "react";
import { createSessionStatistics, applyStatisticsTick, summarizeSession } from "../utils/monitoringStatistics";

const initial = { status: "idle", sessionId: null, startedAt: null, endedAt: null, stats: null, summary: null };

export default function useMonitoringSession({ onStopMonitoring } = {}) {
  const [session, setSession] = useState(initial);
  const sessionRef = useRef(session);
  const tickRef = useRef(null);
  useEffect(() => { sessionRef.current = session; }, [session]);

  const stopMonitoring = useCallback(() => onStopMonitoring?.(), [onStopMonitoring]);
  const stopMonitoringRef = useRef(stopMonitoring);
  useEffect(() => { stopMonitoringRef.current = stopMonitoring; }, [stopMonitoring]);
  const start = useCallback(() => {
    if (sessionRef.current.status === "active" || sessionRef.current.status === "paused") return;
    const timestamp = Date.now();
    const sessionId = globalThis.crypto?.randomUUID?.() ?? `session-${timestamp}-${Math.random().toString(36).slice(2)}`;
    const next = { status: "active", sessionId, startedAt: timestamp, endedAt: null, stats: createSessionStatistics(sessionId, timestamp), summary: null };
    sessionRef.current = next;
    setSession(next);
    return next;
  }, []);
  const pause = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "active") return;
    stopMonitoringRef.current();
    const stats = applyStatisticsTick(current.stats, { timestamp: Date.now(), sessionActive: true, cameraActive: false, monitoringStatus: "paused" });
    const next = { ...current, status: "paused", stats };
    sessionRef.current = next;
    setSession(next);
  }, []);
  const resume = useCallback(() => {
    const current = sessionRef.current;
    if (current.status !== "paused") return;
    const next = { ...current, status: "active", stats: { ...current.stats, lastTickAt: Date.now() } };
    sessionRef.current = next;
    setSession(next);
  }, []);
  const finish = useCallback((status = "completed", suppliedStats = null) => {
    const current = sessionRef.current;
    if (!["active", "paused"].includes(current.status)) return;
    stopMonitoringRef.current();
    const endedAt = Date.now();
    const stats = suppliedStats ?? applyStatisticsTick(current.stats, { timestamp: endedAt, sessionActive: current.status === "active", cameraActive: false, monitoringStatus: "stopped" });
    stats.endedAt = endedAt;
    const next = { ...current, status, endedAt, stats, summary: summarizeSession(stats) };
    sessionRef.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    if (session.status !== "active") return undefined;
    tickRef.current = window.setInterval(() => {
      const current = sessionRef.current;
      if (current.status !== "active") return;
      const stats = applyStatisticsTick(current.stats, { timestamp: Date.now(), sessionActive: true, cameraActive: false, monitoringStatus: "inactive" });
      const next = { ...current, stats };
      sessionRef.current = next;
      setSession(next);
    }, 1000);
    return () => window.clearInterval(tickRef.current);
  }, [session.status, session.sessionId]);

  useEffect(() => () => stopMonitoring(), [stopMonitoring]);
  return { session, start, pause, resume, finish };
}
