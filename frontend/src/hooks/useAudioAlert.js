import { useEffect } from "react";
import useNotifications from "./useNotifications";

export default function useAudioAlert({ active, allowed = true, volume: configuredVolume = 0.12 }) {
  const { stopDrowsinessAudio, playDrowsinessAudio, audioEnabled, audioStatus, audioPlayedCount, enableAudio, playTestSound, setAudioVolume, disableAudio } = useNotifications();

  useEffect(() => {
    if (!active) stopDrowsinessAudio();
  }, [active, stopDrowsinessAudio]);

  const play = async (eventId) => {
    if (!active || !allowed) return false;
    return playDrowsinessAudio(eventId);
  };

  return {
    enabled: audioEnabled && allowed,
    volume: configuredVolume,
    status: allowed ? audioStatus : "disabled in notification preferences",
    playedCount: audioPlayedCount,
    enable: enableAudio,
    test: playTestSound,
    play,
    setVolume: setAudioVolume,
    disable: disableAudio,
  };
}
