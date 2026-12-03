import { DROWSINESS_CONFIG } from "../config/drowsinessConfig";

export class AudioAlertService {
  constructor({ AudioContextConstructor = globalThis.AudioContext || globalThis.webkitAudioContext, now = () => Date.now(), settings = DROWSINESS_CONFIG } = {}) {
    this.AudioContextConstructor = AudioContextConstructor;
    this.now = now;
    this.settings = settings;
    this.context = null;
    this.enabled = false;
    this.volume = settings.alarmVolume;
    this.lastPlayedAt = -Infinity;
    this.playing = new Map();
    this.playedEvents = new Set();
  }

  async enable() {
    if (!this.AudioContextConstructor) throw new Error("Audio alerts are not supported by this browser.");
    if (!this.context || this.context.state === "closed") this.context = new this.AudioContextConstructor();
    await this.context.resume();
    if (this.context.state !== "running") throw new Error("Audio output could not be started. Use the test sound after checking browser audio permission.");
    this.enabled = true;
    return true;
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return false;
    this.volume = Math.min(0.3, Math.max(0, value));
    return true;
  }

  async play(eventId = null, { force = false, ignoreCooldown = false, kind = "drowsiness" } = {}) {
    if (!this.enabled || !this.context || this.context.state !== "running") return false;
    if (!force && eventId && this.playedEvents.has(eventId)) return false;
    if (!force && !ignoreCooldown && kind === "drowsiness" && this.now() - this.lastPlayedAt < this.settings.audibleAlertCooldownMs) return false;
    if (this.playing.size) return false;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const durationSeconds = this.settings.alarmBeepDurationMs / 1000;
    const started = this.context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(this.settings.alarmFrequencyHz, started);
    gain.gain.setValueAtTime(Math.max(0.0001, this.volume), started);
    gain.gain.exponentialRampToValueAtTime(0.0001, started + durationSeconds);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    this.playing.set(oscillator, kind);
    oscillator.addEventListener("ended", () => this.playing.delete(oscillator), { once: true });
    oscillator.start(started);
    oscillator.stop(started + durationSeconds);
    if (kind === "drowsiness") this.lastPlayedAt = this.now();
    if (eventId) {
      this.playedEvents.add(eventId);
      if (this.playedEvents.size > 100) this.playedEvents.delete(this.playedEvents.values().next().value);
    }
    return true;
  }

  async playTimer(eventId) { return this.play(eventId, { ignoreCooldown: true, kind: "timer" }); }

  stop(kind = null) {
    for (const [oscillator, playingKind] of this.playing) {
      if (kind && kind !== playingKind) continue;
      try { oscillator.stop(); } catch { /* It may have already ended. */ }
      this.playing.delete(oscillator);
    }
  }

  disable() {
    this.enabled = false;
    this.stop();
  }

  stopDrowsiness() { this.stop("drowsiness"); }

  async close() {
    this.disable();
    if (this.context && this.context.state !== "closed") await this.context.close();
    this.context = null;
  }
}
