import { beforeEach, describe, expect, it } from "vitest";
import { RecommendationEngine, createApplicationEvent, createNotification } from "./recommendationEngine";

describe("deterministic recommendation engine", () => {
  let now;
  let engine;
  beforeEach(() => { now = 10_000; engine = new RecommendationEngine({ now: () => now }); });

  it("rejects malformed and unsupported events", () => {
    expect(createApplicationEvent({ id: "", type: "PROLONGED_EYE_CLOSURE", source: "face", timestamp: now })).toBeNull();
    expect(engine.evaluate({ id: "x", type: "NOT_REAL", source: "test", timestamp: now })).toBeNull();
    expect(createNotification({ ruleId: "not-real", event: {} })).toBeNull();
    const safe = createApplicationEvent({ id: "safe", type: "PROLONGED_EYE_CLOSURE", source: "test", timestamp: now, metadata: { repeated: true, landmarks: [{ x: 1, y: 2 }], image: "private" } });
    expect(safe.metadata).toEqual({ repeated: true });
  });

  it("creates one validated drowsiness notification and maps repeated events to rest guidance", () => {
    const event = { id: "closure-1", type: "PROLONGED_EYE_CLOSURE", source: "drowsiness", sessionId: "s1", timestamp: now, metadata: { repeated: true } };
    const notification = engine.evaluate(event);
    expect(notification.priority).toBe("high");
    expect(notification.message).toContain("consider ending your study session");
    expect(engine.evaluate(event)).toBeNull();
  });

  it("respects disabled preferences and suppresses duplicate drowsiness notifications", () => {
    engine.updatePreferences({ drowsiness: false });
    expect(engine.evaluate({ id: "closure-1", type: "PROLONGED_EYE_CLOSURE", source: "drowsiness", timestamp: now })).toBeNull();
    engine.updatePreferences({ drowsiness: true });
    expect(engine.evaluate({ id: "closure-2", type: "PROLONGED_EYE_CLOSURE", source: "drowsiness", timestamp: now })).not.toBeNull();
    expect(engine.evaluate({ id: "closure-3", type: "PROLONGED_EYE_CLOSURE", source: "drowsiness", timestamp: now + 1 })).toBeNull();
  });

  it("coalesces study, stretching, hydration, and eye reminders at shared active-time thresholds", () => {
    engine.updatePreferences({ breakIntervalMinutes: 25, stretchingIntervalMinutes: 50, hydrationIntervalMinutes: 60, eyeRelaxationIntervalMinutes: 20 });
    expect(engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 20 * 60_000, timestamp: now })).toHaveLength(1);
    now += 1;
    const combined = engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 50 * 60_000, timestamp: now });
    expect(combined[0].relatedRuleIds).toContain("studyBreak");
    expect(combined[0].relatedRuleIds).toContain("stretching");
  });

  it("coalesces non-break reminders without implying a break when that rule is disabled", () => {
    engine.updatePreferences({ breakReminders: false, stretching: false, hydrationIntervalMinutes: 60, eyeRelaxationIntervalMinutes: 60 });
    const [notification] = engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 60 * 60_000, timestamp: 60 * 60_000 });
    expect(notification.title).toBe("Study reminders");
    expect(notification.category).not.toBe("study-break");
    expect(notification.message).toMatch(/water/i);
    expect(notification.message).toMatch(/eyes/i);
  });

  it("does not produce reminders before threshold, repeats at later thresholds, and handles invalid durations", () => {
    engine.updatePreferences({ eyeRelaxation: false, hydration: false, stretching: false });
    expect(engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 24 * 60_000 })).toHaveLength(0);
    expect(engine.evaluateStudyReminders({ sessionId: "s1", activeMs: -1 })).toHaveLength(0);
    expect(engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 25 * 60_000, timestamp: 25 * 60_000 })).toHaveLength(1);
    expect(engine.evaluateStudyReminders({ sessionId: "s1", activeMs: 50 * 60_000, timestamp: 50 * 60_000 })).toHaveLength(1);
  });

  it("only reports sustained monitoring interruption and resolves it on recovery", () => {
    expect(engine.updateMonitoring({ sessionId: "s1", active: true, optedIn: true, status: "no-face", timestamp: now })).toHaveLength(0);
    const outputs = engine.updateMonitoring({ sessionId: "s1", active: true, optedIn: true, status: "no-face", timestamp: now + 10_000 });
    expect(outputs).toHaveLength(1);
    engine.updateMonitoring({ sessionId: "s1", active: true, optedIn: true, status: "face-detected", timestamp: now + 11_000 });
    expect(engine.getNotifications()[0].dismissed).toBe(true);
  });

  it("retains a bounded in-memory notification history", () => {
    const many = new RecommendationEngine({ now: () => now });
    for (let i = 0; i < 130; i += 1) many.evaluate({ id: `id-${i}`, type: "SESSION_COMPLETED", source: "session", timestamp: now + i });
    expect(many.getNotifications()).toHaveLength(100);
  });
});
