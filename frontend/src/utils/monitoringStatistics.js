export function createSessionStatistics(sessionId, startedAt) {
  return {
    sessionId,
    startedAt,
    endedAt: null,
    activeMs: 0,
    monitoredMs: 0,
    facePresentMs: 0,
    noFaceMs: 0,
    multipleFaceMs: 0,
    uncertainMs: 0,
    unmonitoredMs: 0,
    validExpressionObservations: 0,
    expressionCounts: {},
    lastTickAt: startedAt,
  };
}

export function applyStatisticsTick(stats, { timestamp, sessionActive, cameraActive, monitoringStatus }) {
  const next = { ...stats, expressionCounts: { ...stats.expressionCounts } };
  const elapsed = Math.max(0, timestamp - next.lastTickAt);
  const bounded = Math.min(elapsed, 3000);
  if (sessionActive) next.activeMs += elapsed;
  if (sessionActive && cameraActive) {
    if (elapsed <= 3000 && monitoringStatus === "face-detected") {
      next.monitoredMs += bounded;
      next.facePresentMs += bounded;
    } else if (elapsed <= 3000 && monitoringStatus === "no-face") {
      next.monitoredMs += bounded;
      next.noFaceMs += bounded;
    } else if (elapsed <= 3000 && monitoringStatus === "multiple-faces") {
      next.monitoredMs += bounded;
      next.multipleFaceMs += bounded;
    } else if (elapsed <= 3000) next.uncertainMs += bounded;
    else next.unmonitoredMs += elapsed;
  } else if (sessionActive) next.unmonitoredMs += elapsed;
  next.lastTickAt = timestamp;
  return next;
}

export function addExpressionObservation(stats, expression) {
  if (!expression) return stats;
  return {
    ...stats,
    validExpressionObservations: stats.validExpressionObservations + 1,
    expressionCounts: {
      ...stats.expressionCounts,
      [expression]: (stats.expressionCounts[expression] ?? 0) + 1,
    },
  };
}

export function summarizeSession(stats) {
  const percentage = (numerator, denominator) => denominator > 0 ? (numerator / denominator) * 100 : 0;
  const expressions = Object.fromEntries(Object.entries(stats.expressionCounts).map(([label, count]) => [
    label,
    percentage(count, stats.validExpressionObservations),
  ]));
  return {
    ...stats,
    monitoringCoveragePercent: percentage(stats.monitoredMs, stats.activeMs),
    facePresencePercent: percentage(stats.facePresentMs, stats.monitoredMs),
    expressions,
  };
}
