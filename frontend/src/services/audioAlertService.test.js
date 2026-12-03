import { describe, expect, it, vi } from "vitest";
import { AudioAlertService } from "./audioAlertService";

class FakeAudioContext {
  constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = {}; this.oscillators = []; }
  async resume() { this.state = "running"; }
  async close() { this.state = "closed"; }
  createOscillator() {
    const oscillator = { frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), addEventListener: vi.fn((_, listener) => { oscillator.onEnded = listener; }) };
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() { return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() }; }
}

describe("local audio alert", () => {
  it("requires explicit enablement, plays one bounded tone, applies volume and cooldown", async () => {
    let time = 100000;
    const audio = new AudioAlertService({ AudioContextConstructor: FakeAudioContext, now: () => time });
    expect(await audio.play("event-1")).toBe(false);
    await audio.enable();
    audio.setVolume(0.08);
    expect(await audio.play("event-1")).toBe(true);
    expect(await audio.play("event-1")).toBe(false);
    expect(await audio.play("event-2")).toBe(false);
    expect(audio.context.oscillators).toHaveLength(1);
    expect(audio.context.oscillators[0].stop).toHaveBeenCalledWith(expect.any(Number));
    time += 31000;
    audio.context.oscillators[0].onEnded();
    expect(await audio.play("event-2")).toBe(true);
    audio.disable();
    expect(audio.enabled).toBe(false);
    await audio.close();
    expect(audio.context).toBeNull();
  });

  it("handles unsupported audio without attempting playback", async () => {
    const audio = new AudioAlertService({ AudioContextConstructor: null });
    await expect(audio.enable()).rejects.toThrow(/not supported/i);
    expect(await audio.play("event")).toBe(false);
  });

  it("plays timer completion through the shared service without applying the drowsiness cooldown", async () => {
    const audio = new AudioAlertService({ AudioContextConstructor: FakeAudioContext, now: () => 100000 });
    await audio.enable();
    expect(await audio.play("drowsy-1")).toBe(true);
    audio.context.oscillators[0].onEnded();
    expect(await audio.playTimer("timer-1")).toBe(true);
    expect(audio.context.oscillators).toHaveLength(2);
    await audio.close();
  });
});
