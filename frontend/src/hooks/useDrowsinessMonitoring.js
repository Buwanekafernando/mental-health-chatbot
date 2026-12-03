import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DROWSINESS_CONFIG } from "../config/drowsinessConfig";
import { DrowsinessDetectionService } from "../services/drowsinessDetectionService";

export default function useDrowsinessMonitoring({ sessionId, sessionActive, cameraEnabled, calibration, onAlertEvent }) {
  const service = useMemo(() => new DrowsinessDetectionService({ sessionId }), [sessionId]);
  const calibrationRef = useRef(calibration);
  const activeRef = useRef({ sessionActive, cameraEnabled });
  const alertCallback = useRef(onAlertEvent);
  const lastInterfaceUpdate = useRef(0);
  const lastEventId = useRef(null);
  const [storedState, setStoredState] = useState(() => ({ sessionId, value: service.snapshot() }));
  const state = storedState.sessionId === sessionId ? storedState.value : service.snapshot();
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    calibrationRef.current = calibration;
    activeRef.current = { sessionActive, cameraEnabled };
    alertCallback.current = onAlertEvent;
  }, [state, calibration, sessionActive, cameraEnabled, onAlertEvent]);

  useEffect(() => {
    service.reset(sessionId);
    lastEventId.current = null;
    lastInterfaceUpdate.current = 0;
  }, [service, sessionId]);

  const observe = useCallback((result, metadata = {}) => {
    if (!activeRef.current.sessionActive || !activeRef.current.cameraEnabled) return;
    service.resume();
    if (result?.status === "inactive") {
      const paused = service.pause();
      setStoredState({ sessionId, value: paused });
      return;
    }
    const currentCalibration = calibrationRef.current;
    const output = service.observe(result, {
      threshold: currentCalibration?.valid ? currentCalibration.threshold : DROWSINESS_CONFIG.initialEarThreshold,
      calibrationStatus: currentCalibration?.valid ? currentCalibration.mode : "threshold-based",
      inferenceDurationMs: metadata.inferenceDurationMs ?? null,
    });
    if (output.event && output.event.id !== lastEventId.current) {
      lastEventId.current = output.event.id;
      alertCallback.current?.(output.event);
    }
    const changed = output.drowsinessState !== stateRef.current.drowsinessState || Boolean(output.event);
    if (changed || performance.now() - lastInterfaceUpdate.current >= DROWSINESS_CONFIG.interfaceUpdateIntervalMs) {
      lastInterfaceUpdate.current = performance.now();
      setStoredState({ sessionId, value: output });
    }
  }, [service, sessionId]);

  const finish = useCallback(({ audibleAlerts = 0 } = {}) => service.summary({ audibleAlerts, calibration: calibrationRef.current }), [service]);
  const markAlert = useCallback((eventId, triggered) => setStoredState({ sessionId, value: service.markAlert(eventId, triggered) }), [service, sessionId]);
  const dismissEvent = useCallback((eventId) => setStoredState({ sessionId, value: service.dismissEvent(eventId) }), [service, sessionId]);
  const reportIncorrect = useCallback((eventId) => setStoredState({ sessionId, value: service.reportIncorrectEvent(eventId) }), [service, sessionId]);
  const pause = useCallback(() => setStoredState({ sessionId, value: service.pause() }), [service, sessionId]);
  const reset = useCallback(() => { service.reset(sessionId); lastEventId.current = null; setStoredState({ sessionId, value: service.snapshot() }); }, [service, sessionId]);

  const displayed = !sessionActive || !cameraEnabled ? { ...state, monitoringAvailability: "inactive", eyeState: "unavailable", drowsinessState: "inactive", leftEar: null, rightEar: null, combinedEar: null, closureDurationMs: 0, monitoringQuality: "inactive" } : state;
  return { ...displayed, observe, finish, markAlert, dismissEvent, reportIncorrect, pause, reset };
}
