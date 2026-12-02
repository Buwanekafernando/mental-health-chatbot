import { useCallback, useEffect, useRef, useState } from "react";
import { MONITORING_THRESHOLDS } from "../config/monitoringConfig";

export default function useCamera({ enabled, videoRef, onStream, onUnavailable, onStopped, restartKey = 0 } = {}) {
  const generationRef = useRef(0);
  const streamRef = useRef(null);
  const [status, setStatus] = useState("inactive");
  const stopRef = useRef(() => {});

  const stop = useCallback(() => stopRef.current(), []);
  stopRef.current = () => {
    generationRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    if (videoRef?.current) videoRef.current.srcObject = null;
    setStatus("inactive");
    onStopped?.();
  };

  useEffect(() => {
    if (!enabled) { stop(); return undefined; }
    const generation = ++generationRef.current;
    let disposed = false;
    let stream = null;
    const videoElement = videoRef.current;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stopRef.current();
      else if (status === "inactive") onUnavailable?.("resume-required", "Monitoring stopped while this tab was hidden. Resume it intentionally when ready.");
    };
    const onTrackEnded = () => {
      stopRef.current();
      onUnavailable?.("disconnected", "Camera disconnected. You can continue studying without monitoring.");
    };
    const start = async () => {
      if (!window.isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
        onUnavailable?.("unavailable", "Camera access requires HTTPS or localhost."); return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        onUnavailable?.("unavailable", "This browser does not support camera access."); return;
      }
      setStatus("requesting");
      try {
        stream = await navigator.mediaDevices.getUserMedia(MONITORING_THRESHOLDS.cameraConstraints);
        if (disposed || generation !== generationRef.current || document.visibilityState === "hidden") {
          stream.getTracks().forEach((track) => track.stop()); return;
        }
        streamRef.current = stream;
        const video = videoElement;
        if (!video) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.srcObject = stream;
        stream.getTracks().forEach((track) => track.addEventListener("ended", onTrackEnded, { once: true }));
        await video.play().catch(() => {});
        if (disposed || generation !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
        setStatus("active");
        onStream?.(stream);
      } catch (error) {
        const message = error?.name === "NotAllowedError" ? "Camera permission was denied. You can continue without monitoring."
          : error?.name === "NotFoundError" ? "No camera was found. You can continue without monitoring."
            : "Camera unavailable. You can continue studying without monitoring.";
        setStatus("unavailable");
        onUnavailable?.("unavailable", message);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      disposed = true;
      generationRef.current += 1;
      document.removeEventListener("visibilitychange", onVisibility);
      if (streamRef.current === stream) {
        streamRef.current = null;
        stream?.getTracks().forEach((track) => { track.removeEventListener("ended", onTrackEnded); track.stop(); });
      }
      if (videoElement) videoElement.srcObject = null;
      onStopped?.();
    };
  // `status` is intentionally excluded: visibility uses the latest state only to require explicit resumption.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, onStream, onUnavailable, onStopped, restartKey, stop, videoRef]);

  return { status, stop };
}
