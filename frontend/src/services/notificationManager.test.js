import { describe, expect, it } from "vitest";
import { NotificationManager, validateNotificationPreferences } from "./notificationManager";

describe("temporary notification manager", () => {
  it("validates preferences and preserves safe defaults for invalid values", () => {
    expect(validateNotificationPreferences({ breakIntervalMinutes: 1, snoozeMinutes: 7, audioVolume: 9 })).toMatchObject({ breakIntervalMinutes: 25, snoozeMinutes: 5, audioVolume: 0.3 });
    expect(validateNotificationPreferences({ breakIntervalMinutes: 30, drowsiness: false })).toMatchObject({ breakIntervalMinutes: 30, drowsiness: false });
  });

  it("counts active timestamps only and skips missed reminder floods on resume", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 0);
    manager.tick(25 * 60_000);
    expect(manager.snapshot().notifications).toHaveLength(1);
    manager.pauseSession(30 * 60_000);
    manager.tick(3 * 60 * 60_000);
    expect(manager.snapshot().activeStudyMs).toBe(30 * 60_000);
    manager.resumeSession(3 * 60 * 60_000);
    manager.tick(3 * 60 * 60_000 + 20 * 60_000);
    expect(manager.snapshot().activeStudyMs).toBe(50 * 60_000);
    expect(manager.snapshot().notifications.filter((item) => item.category === "study-break")).toHaveLength(2);
  });

  it("supports camera-free reminders, preference changes, and session cancellation", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 1000);
    manager.updatePreferences({ hydration: false });
    manager.tick(1000 + 25 * 60_000);
    expect(manager.snapshot().notifications.some((item) => item.category === "study-break")).toBe(true);
    expect(manager.snapshot().notifications.some((item) => item.category === "hydration")).toBe(false);
    manager.finishSession("cancelled", 1000 + 26 * 60_000);
    manager.tick(1000 + 5 * 60 * 60_000);
    expect(manager.snapshot().sessionStatus).toBe("cancelled");
    expect(manager.snapshot().notifications.some((item) => item.title === "Session complete")).toBe(false);
  });

  it("emits completion but no cancellation encouragement, and expires obsolete snoozes", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 0);
    manager.finishSession("completed", 60_000);
    const completion = manager.snapshot().notifications.find((item) => item.title === "Session complete");
    expect(completion).toBeTruthy();
    manager.startSession("s2", 70_000);
    manager.tick(25 * 60_000 + 70_000);
    const reminder = manager.snapshot().notifications.find((item) => item.category === "study-break");
    manager.snooze(reminder.id, 5, 25 * 60_000 + 70_000);
    manager.finishSession("completed", 26 * 60_000 + 70_000);
    expect(manager.snapshot().notifications.find((item) => item.id === reminder.id).dismissed).toBe(true);
    expect(manager.snapshot().notifications.find((item) => item.id === reminder.id).snoozedUntil).toBeNull();
  });

  it("releases a snooze only while its originating session remains active", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 0);
    manager.tick(20 * 60_000);
    const reminder = manager.snapshot().notifications.find((item) => item.category === "eye-relaxation");
    manager.snooze(reminder.id, 5, 20 * 60_000);
    manager.tick(25 * 60_000);
    const released = manager.snapshot().notifications.find((item) => item.id === reminder.id);
    expect(released.snoozedUntil).toBeNull();
    expect(released.read).toBe(false);
  });

  it("keeps a snoozed reminder quiet while paused and rechecks its preference on resume", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 0);
    manager.tick(20 * 60_000);
    const reminder = manager.snapshot().notifications.find((item) => item.category === "eye-relaxation");
    manager.snooze(reminder.id, 5, 20 * 60_000);
    manager.pauseSession(21 * 60_000);
    manager.tick(30 * 60_000);
    expect(manager.snapshot().notifications.find((item) => item.id === reminder.id).snoozedUntil).not.toBeNull();
    manager.updatePreferences({ eyeRelaxation: false });
    manager.resumeSession(31 * 60_000);
    manager.tick(31 * 60_000);
    expect(manager.snapshot().notifications.find((item) => item.id === reminder.id).dismissed).toBe(true);
  });

  it("manages read, dismiss, incorrect-alert feedback, and the history bound", () => {
    const manager = new NotificationManager();
    const alert = manager.ingest({ id: "eye-event", type: "PROLONGED_EYE_CLOSURE", source: "monitor", timestamp: 1000, metadata: { repeated: false, landmarks: [{ x: 1, y: 2 }] } });
    expect(alert).toBeTruthy();
    expect(manager.snapshot().notifications[0].audioPlaybackStatus).toBe("not-requested");
    manager.reportAudio("eye-event", true);
    manager.reportFeedback(alert.id, "looking-down", 1100);
    expect(manager.snapshot().notifications[0].audioPlaybackStatus).toBe("played");
    expect(manager.snapshot().feedback[0].sourceEventId).toBe("eye-event");
    manager.markRead(alert.id);
    expect(manager.snapshot().unreadCount).toBe(0);
    manager.dismiss(alert.id);
    expect(manager.snapshot().notifications[0].dismissed).toBe(true);
    for (let i = 0; i < 120; i += 1) manager.ingest({ id: `done-${i}`, type: "SESSION_COMPLETED", source: "session", timestamp: 2000 + i });
    expect(manager.snapshot().notifications.length).toBeLessThanOrEqual(100);
  });

  it("only recommends monitoring guidance after a sustained opted-in interruption and clears it on recovery", () => {
    const manager = new NotificationManager();
    manager.startSession("s1", 0);
    manager.updateMonitoring({ status: "multiple-faces", optedIn: false, timestamp: 0 });
    manager.tick(20_000);
    expect(manager.snapshot().notifications).toHaveLength(0);
    manager.updateMonitoring({ status: "multiple-faces", optedIn: true, timestamp: 20_000 });
    manager.tick(30_000);
    const notice = manager.snapshot().notifications.find((item) => item.category === "monitoring-quality");
    expect(notice).toBeTruthy();
    manager.updateMonitoring({ status: "face-detected", optedIn: true, timestamp: 31_000 });
    expect(manager.snapshot().notifications.find((item) => item.id === notice.id).dismissed).toBe(true);
  });
});
