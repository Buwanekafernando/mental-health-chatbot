import { createContext } from "react";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "../config/notificationConfig";

const noop = () => {};
const fallback = {
  notifications: [], preferences: DEFAULT_NOTIFICATION_PREFERENCES, unreadCount: 0, activeStudyMs: 0,
  sessionStatus: "idle", feedback: [], toast: null, ingest: noop, startSession: noop,
  pauseSession: noop, resumeSession: noop, finishSession: noop, updateMonitoring: noop,
  updatePreferences: noop, markRead: noop, markAllRead: noop, dismiss: noop, snooze: noop,
  reportFeedback: noop, reportAudio: noop, clearHistory: noop, reset: noop, clearToast: noop,
};

export default createContext(fallback);
