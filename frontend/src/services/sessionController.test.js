import { describe, expect, it } from "vitest";
import { DEFAULT_SESSION_CONFIG, TIMER_PRESETS, configForMode, validateSessionConfig } from "../config/timerPresets";
import { calculateSessionStatistics, createStudySessionRecord, StudySessionController } from "./sessionController";

function fixture() {
  let mono = 0; let wall = new Date(2026, 0, 1, 12).getTime();
  const controller = new StudySessionController({ clock: { monoNow: () => mono, wallNow: () => wall } });
  return { controller, advance(ms, wallDelta = ms) { mono += ms; wall += wallDelta; return controller.tick(); }, time() { return { mono, wall }; } };
}

function tickInSteps(f, milliseconds, step = 1000) {
  for (let elapsed = 0; elapsed < milliseconds; elapsed += step) f.advance(Math.min(step, milliseconds - elapsed));
}

describe("Phase 6 session configuration and controller", () => {
  it("exposes the requested presets and validates custom bounds", () => {
    expect(TIMER_PRESETS.quick.focusSeconds).toBe(15 * 60);
    expect(TIMER_PRESETS.pomodoro.shortBreakSeconds).toBe(5 * 60);
    expect(TIMER_PRESETS.extended.focusSeconds).toBe(50 * 60);
    expect(TIMER_PRESETS.deep.focusSeconds).toBe(90 * 60);
    expect(validateSessionConfig({ focusSeconds: 1, focusCycles: 99, shortBreakSeconds: 60 }, DEFAULT_SESSION_CONFIG)).toMatchObject({ focusSeconds: DEFAULT_SESSION_CONFIG.focusSeconds, focusCycles: 4, shortBreakSeconds: 60 });
    expect(configForMode("stopwatch").mode).toBe("stopwatch");
    expect(configForMode("custom").mode).toBe("custom");
  });

  it("starts once, calculates countdown from elapsed monotonic timestamps, and completes exactly once", () => {
    const f = fixture(); const { controller } = f;
    const config = { ...DEFAULT_SESSION_CONFIG, mode: "custom", focusSeconds: 5 * 60, focusCycles: 1, autoBreakStart: true };
    expect(controller.start(config)).toBe(true);
    expect(controller.start(config)).toBe(false);
    tickInSteps(f, 120_000);
    expect(controller.snapshot().remainingMs).toBe(180_000);
    tickInSteps(f, 180_000);
    expect(controller.snapshot().phase).toBe("COMPLETED");
    expect(controller.snapshot().record.status).toBe("completed");
    expect(controller.snapshot().record.completed_focus_cycles).toBe(1);
    expect(controller.drainEvents().filter((event) => event.type === "FOCUS_INTERVAL_COMPLETED")).toHaveLength(1);
    expect(controller.tick().phase).toBe("COMPLETED");
    expect(controller.drainEvents()).toHaveLength(0);
  });

  it("preserves remaining time through pause/resume and counts paused duration once", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "custom", focusSeconds: 300 });
    tickInSteps(f, 60_000);
    controller.pause();
    expect(controller.snapshot().phase).toBe("FOCUS_PAUSED");
    expect(controller.snapshot().remainingMs).toBe(240_000);
    f.advance(30_000);
    controller.resume();
    expect(controller.snapshot().record.paused_seconds).toBe(30);
    tickInSteps(f, 15_000);
    expect(controller.snapshot().remainingMs).toBe(225_000);
  });

  it("auto-pauses after a delayed callback without fabricating active time", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "stopwatch" });
    f.advance(30_000);
    expect(controller.snapshot().phase).toBe("FOCUS_PAUSED");
    expect(controller.snapshot().record.active_focus_seconds).toBe(0);
    expect(controller.snapshot().record.interrupted_seconds).toBe(30);
    expect(controller.drainEvents().some((event) => event.type === "SESSION_PAUSED" && event.metadata.reason === "delayed-callback")).toBe(true);
  });

  it("supports stopwatch without countdown completion events", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "stopwatch" });
    tickInSteps(f, 10_000);
    expect(controller.snapshot().remainingMs).toBeNull();
    expect(controller.snapshot().stopwatchElapsedMs).toBe(10_000);
    expect(controller.drainEvents().some((event) => event.type === "FOCUS_INTERVAL_COMPLETED")).toBe(false);
    controller.endEarly();
    expect(controller.snapshot().record.status).toBe("completed");
  });

  it("runs multiple cycles, schedules a long break at the configured frequency, and skips breaks without counting them completed", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "custom", focusSeconds: 300, shortBreakSeconds: 60, longBreakSeconds: 300, focusCycles: 3, longBreakEvery: 2 });
    tickInSteps(f, 300_000);
    expect(controller.snapshot().phase).toBe("AWAITING_NEXT_INTERVAL");
    expect(controller.takeBreak()).toBe(true);
    expect(controller.snapshot().breakKind).toBe("short");
    controller.skipBreak();
    expect(controller.snapshot().record.break_intervals[0].status).toBe("skipped");
    controller.continueNext();
    tickInSteps(f, 300_000);
    expect(controller.snapshot().phase).toBe("AWAITING_NEXT_INTERVAL");
    expect(controller.takeBreak()).toBe(true);
    expect(controller.snapshot().breakKind).toBe("long");
  });

  it("lets the last planned focus interval finish without a final break", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "custom", focusSeconds: 300, focusCycles: 1, autoBreakStart: true });
    tickInSteps(f, 300_000);
    expect(controller.snapshot().phase).toBe("COMPLETED");
    expect(controller.snapshot().record.break_intervals).toHaveLength(0);
  });

  it("supports manual breaks and ending early without marking an incomplete focus interval complete", () => {
    const f = fixture(); const { controller } = f;
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "custom", focusSeconds: 300 });
    tickInSteps(f, 60_000);
    controller.takeBreak();
    expect(controller.snapshot().phase).toBe("BREAK_ACTIVE");
    tickInSteps(f, 300_000);
    expect(controller.snapshot().phase).toBe("AWAITING_NEXT_INTERVAL");
    controller.continueNext();
    f.advance(10_000);
    controller.endEarly();
    expect(controller.snapshot().record.status).toBe("ended-early");
    expect(controller.snapshot().record.completed_focus_cycles).toBe(0);
    expect(controller.snapshot().record.focus_intervals.every((interval) => interval.status !== "completed")).toBe(true);
  });

  it("cancels sessions distinctly and rejects invalid transitions", () => {
    const f = fixture(); const { controller } = f;
    expect(controller.pause()).toBe(false);
    expect(controller.continueNext()).toBe(false);
    controller.start();
    expect(controller.cancel()).toBe(true);
    expect(controller.snapshot().phase).toBe("CANCELLED");
    expect(controller.snapshot().record.status).toBe("cancelled");
    expect(controller.start()).toBe(true);
  });

  it("tracks local-date totals across midnight and is insensitive to wall-clock jumps for timer duration", () => {
    let mono = 0; let wall = new Date(2026, 5, 1, 23, 59, 59).getTime();
    const controller = new StudySessionController({ clock: { monoNow: () => mono, wallNow: () => wall } });
    controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "stopwatch" });
    mono += 3000; wall += 3000; controller.tick();
    expect(Object.keys(controller.snapshot().record.daily_active_seconds)).toHaveLength(2);
    const activeBeforeClockChange = controller.snapshot().record.active_focus_seconds;
    mono += 1000; wall -= 60 * 60_000; controller.tick();
    expect(controller.snapshot().record.active_focus_seconds).toBe(activeBeforeClockChange + 1);
    expect(Number.isFinite(calculateSessionStatistics(controller.snapshot().record).plannedCompletionPercent)).toBe(false);
  });

  it("calculates safe session ratios and clamps monitoring to active focus time", () => {
    const record = createStudySessionRecord({ ...DEFAULT_SESSION_CONFIG, mode: "custom" }, { id: "test", createdAt: 0, startedAt: 0 });
    expect(calculateSessionStatistics(record).monitoringCoveragePercent).toBeNull();
    const f = fixture();
    f.controller.start({ ...DEFAULT_SESSION_CONFIG, mode: "stopwatch" });
    f.advance(2000);
    f.controller.recordMonitoringObservation({ status: "face-detected", quality: "usable", landmarks: {} }, { cameraConsented: true });
    f.advance(1000);
    f.controller.recordMonitoringObservation({ status: "face-detected", quality: "usable", landmarks: {} }, { cameraConsented: true });
    const snapshot = f.controller.snapshot();
    expect(snapshot.record.valid_monitoring_seconds).toBeLessThanOrEqual(snapshot.record.active_focus_seconds);
    expect(snapshot.summary.plannedCompletionPercent).toBeNull();
  });
});
