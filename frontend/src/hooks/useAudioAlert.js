import { useCallback, useEffect, useState } from "react";
import { AudioAlertService } from "../services/audioAlertService";

export default function useAudioAlert({ active, allowed = true, volume: configuredVolume = 0.12 }) {
  const [service] = useState(() => new AudioAlertService());
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("not-enabled");
  const [playedCount, setPlayedCount] = useState(0);

  useEffect(() => {
    if (!active) service.stop();
  }, [active, service]);
  useEffect(() => { service.setVolume(configuredVolume); }, [service, configuredVolume]);
  useEffect(() => () => { service.close(); }, [service]);

  const enable = useCallback(async () => {
    try {
      await service.enable();
      setEnabled(true);
      setStatus("ready");
      return true;
    } catch (error) {
      setEnabled(false);
      setStatus(error instanceof Error ? error.message : "Audio output is unavailable.");
      return false;
    }
  }, [service]);

  const test = useCallback(async () => {
    const ready = service.enabled || await enable();
    if (!ready) return false;
    const played = await service.play(`test-${Date.now()}`, { force: true });
    setStatus(played ? "Test sound played." : "Test sound could not be played.");
    return played;
  }, [enable, service]);

  const play = useCallback(async (eventId) => {
    if (!active || !allowed || !enabled) return false;
    const played = await service.play(eventId);
    if (played) setPlayedCount((count) => count + 1);
    return played;
  }, [active, allowed, enabled, service]);

  const setVolume = useCallback((value) => {
    const next = Math.min(0.3, Math.max(0, Number(value)));
    service.setVolume(next);
  }, [service]);

  const disable = useCallback(() => {
    service.disable();
    setEnabled(false);
    setStatus("disabled");
  }, [service]);

  return { enabled: enabled && allowed, volume: configuredVolume, status: allowed ? status : "disabled in notification preferences", playedCount, enable, test, play, setVolume, disable };
}
