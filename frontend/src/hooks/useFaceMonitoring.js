import { useCallback, useEffect, useRef, useState } from "react";
import useCamera from "./useCamera";
import { loadFaceModels } from "../services/faceModelService";
import { detectFaces } from "../services/faceDetectionService";
import { MONITORING_THRESHOLDS } from "../config/monitoringConfig";
import { ExpressionSmoother } from "../utils/expressionSmoothing";

const initial = { modelStatus: "idle", monitoringStatus: "inactive", faceCount: null, detectionConfidence: null, expression: null, expressionConfidence: null, expressionProbabilities: null, candidateExpression: null, qualityStatus: "unmonitored", lastObservationAt: null, inferenceDurationMs: null, error: null, box: null, frameSize: null };

export default function useFaceMonitoring({ sessionId, sessionActive, cameraConsent, onMonitoringState, onExpressionObservation, onResumeRequired }) {
  const videoRef = useRef(null);
  const smoother = useRef(new ExpressionSmoother());
  const generation = useRef(0);
  const timer = useRef(null);
  const [state, setState] = useState(initial);
  const [retryVersion, setRetryVersion] = useState(0);
  const callbacks = useRef({ onMonitoringState, onExpressionObservation });
  useEffect(() => { callbacks.current = { onMonitoringState, onExpressionObservation }; }, [onMonitoringState, onExpressionObservation]);
  const resumeCallback = useRef(onResumeRequired);
  useEffect(() => { resumeCallback.current = onResumeRequired; }, [onResumeRequired]);
  const setMonitoring = useCallback((update) => setState((current) => ({ ...current, ...update })), []);
  const enabled = Boolean(sessionId && sessionActive && cameraConsent);

  const handleStream = useCallback(async (stream) => {
    const request = ++generation.current;
    setMonitoring({ monitoringStatus: "waiting-camera", error: null });
    let inFlight = false;
    const loop = async () => {
      if (request !== generation.current || document.visibilityState === "hidden" || inFlight) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        timer.current = window.setTimeout(loop, MONITORING_THRESHOLDS.inferenceIntervalMs); return;
      }
      inFlight = true;
      const start = performance.now();
      try {
        const result = await detectFaces(video, { now: Date.now() });
        if (request !== generation.current || !stream.active || document.visibilityState === "hidden") return;
        let validatedExpression = null;
        const candidate = result.observations?.[0];
        if (candidate) validatedExpression = smoother.current.add(candidate);
        else smoother.current.reset();
        const current = {
          monitoringStatus: result.status,
          faceCount: result.faceCount,
          detectionConfidence: result.detectionConfidence ?? null,
          expression: validatedExpression ?? (result.status === "face-detected" ? smoother.current.getCurrent(Date.now()) : null),
          expressionConfidence: result.expressionConfidence ?? null,
          expressionProbabilities: result.probabilities ?? null,
          candidateExpression: result.candidateExpression ?? null,
          qualityStatus: result.quality ?? result.status,
          lastObservationAt: result.timestamp,
          inferenceDurationMs: performance.now() - start,
          error: null, box: result.box ?? null, frameSize: result.frameSize ?? null,
        };
        setMonitoring(current);
        callbacks.current.onMonitoringState?.(result.status, result.timestamp);
        if (validatedExpression) callbacks.current.onExpressionObservation?.(validatedExpression);
      } catch {
        smoother.current.reset();
        setMonitoring({ monitoringStatus: "error", qualityStatus: "unavailable", expression: null, error: "Face monitoring encountered an error. You may continue without camera monitoring." });
      } finally {
        inFlight = false;
        if (request === generation.current && stream.active && document.visibilityState !== "hidden") {
          const spent = performance.now() - start;
          const delay = Math.min(MONITORING_THRESHOLDS.maximumInferenceIntervalMs, Math.max(MONITORING_THRESHOLDS.inferenceIntervalMs, MONITORING_THRESHOLDS.expressionIntervalMs - spent));
          timer.current = window.setTimeout(loop, delay);
        }
      }
    };
    timer.current = window.setTimeout(loop, 0);
  }, [setMonitoring]);

  const handleUnavailable = useCallback((status, message) => {
    generation.current += 1;
    window.clearTimeout(timer.current);
    smoother.current.reset();
    setMonitoring({ monitoringStatus: status === "resume-required" ? "paused" : "unavailable", qualityStatus: "unavailable", expression: null, error: message });
  }, [setMonitoring]);

  const handleStopped = useCallback(() => {
    generation.current += 1;
    window.clearTimeout(timer.current);
    smoother.current.reset();
    callbacks.current.onMonitoringState?.("paused", Date.now());
  }, []);

  const camera = useCamera({ enabled, videoRef, onStream: handleStream, onUnavailable: handleUnavailable, onStopped: handleStopped, restartKey: retryVersion });
  const stopCamera = camera.stop;

  useEffect(() => {
    if (!enabled) {
      generation.current += 1;
      smoother.current.reset();
      setState({ ...initial, monitoringStatus: sessionActive ? "waiting-camera" : "inactive" });
      return undefined;
    }
    let cancelled = false;
    setMonitoring({ modelStatus: "loading", monitoringStatus: "loading-models" });
    loadFaceModels({ retry: retryVersion > 0 }).then(() => {
      if (!cancelled) setMonitoring({ modelStatus: "ready" });
    }).catch(() => {
      if (!cancelled) {
        generation.current += 1;
        window.clearTimeout(timer.current);
        stopCamera();
        setMonitoring({ modelStatus: "failed", monitoringStatus: "unavailable", qualityStatus: "unavailable", error: "Face models failed to load. Check the local model files and retry." });
      }
    });
    return () => { cancelled = true; };
  }, [enabled, retryVersion, sessionActive, setMonitoring, stopCamera]);

  useEffect(() => {
    if (!enabled) return undefined;
    const visibility = () => {
      if (document.visibilityState === "hidden") {
        stopCamera();
        generation.current += 1;
        window.clearTimeout(timer.current);
        smoother.current.reset();
        setMonitoring({ monitoringStatus: "paused", qualityStatus: "unmonitored", expression: null, error: "Monitoring stopped because this tab is hidden. Resume intentionally to continue." });
        resumeCallback.current?.();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [enabled, stopCamera, setMonitoring]);

  const retry = useCallback(() => setRetryVersion((version) => version + 1), []);
  return { ...state, cameraStatus: camera.status, videoRef, retry, stop: camera.stop, enabled };
}
