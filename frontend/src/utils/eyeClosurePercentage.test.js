import { describe, expect, it } from "vitest";
import { addEyeInterval, calculateEyeClosurePercentage } from "./eyeClosurePercentage";

describe("timestamp eye closure window", () => {
  it("calculates a duration-weighted percentage from valid observed intervals", () => {
    const intervals = [
      { start: 40000, end: 50000, closed: false },
      { start: 50000, end: 60000, closed: true },
    ];
    expect(calculateEyeClosurePercentage(intervals, { now: 60000, windowMs: 20000, minimumCoverage: 0.5 })).toMatchObject({ available: true, percentage: 50, coverageMs: 20000 });
  });

  it("expires old samples, rejects unsupported gaps and enforces coverage", () => {
    const intervals = addEyeInterval([{ start: 0, end: 500, closed: true }], { start: 1000, end: 3000, closed: true }, { now: 3000, windowMs: 1000, maxGapMs: 750 });
    expect(intervals).toEqual([]);
    expect(calculateEyeClosurePercentage([{ start: 99000, end: 100000, closed: true }], { now: 100000, windowMs: 60000, minimumCoverage: 0.3 })).toMatchObject({ available: false, percentage: null, coveragePercent: expect.closeTo(1.67, 1) });
    expect(calculateEyeClosurePercentage([], { now: 0 }).percentage).toBeNull();
  });
});
