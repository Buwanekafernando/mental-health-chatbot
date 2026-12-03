export function addEyeInterval(intervals, { start, end, closed }, { now = end, windowMs = 60000, maxGapMs = 750 } = {}) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > maxGapMs || typeof closed !== "boolean") {
    return intervals.filter((interval) => interval.end > now - windowMs);
  }
  return [...intervals.filter((interval) => interval.end > now - windowMs), { start, end, closed }];
}

export function calculateEyeClosurePercentage(intervals, { now, windowMs = 60000, minimumCoverage = 0.3 } = {}) {
  if (!Number.isFinite(now) || !Number.isFinite(windowMs) || windowMs <= 0) return { available: false, percentage: null, coverageMs: 0, coveragePercent: 0 };
  const startWindow = now - windowMs;
  let coverageMs = 0;
  let closedMs = 0;
  for (const interval of intervals ?? []) {
    const start = Math.max(startWindow, interval.start);
    const end = Math.min(now, interval.end);
    if (end <= start) continue;
    const duration = end - start;
    coverageMs += duration;
    if (interval.closed) closedMs += duration;
  }
  const coveragePercent = (coverageMs / windowMs) * 100;
  const available = coverageMs >= windowMs * minimumCoverage;
  return { available, percentage: available && coverageMs ? (closedMs / coverageMs) * 100 : null, coverageMs, coveragePercent };
}
