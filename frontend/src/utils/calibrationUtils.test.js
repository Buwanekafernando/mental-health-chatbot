import { describe, expect, it } from "vitest";
import { buildEyeCalibration, median, medianAbsoluteDeviation } from "./calibrationUtils";

describe("robust eye calibration", () => {
  it("calculates a midpoint threshold from stable open and closed samples", () => {
    const result = buildEyeCalibration({ openSamples: [0.29, 0.3, 0.31, 0.3, 0.29, 0.3, 0.31, 0.3, 0.29, 0.3], closedSamples: [0.08, 0.09, 0.1, 0.09] });
    expect(result).toMatchObject({ valid: true, mode: "open-and-closed", threshold: expect.any(Number), quality: "good" });
    expect(result.threshold).toBeCloseTo(0.195);
  });

  it("uses documented relative threshold with open samples only", () => {
    const result = buildEyeCalibration({ openSamples: Array(10).fill(0.3) });
    expect(result).toMatchObject({ valid: true, mode: "open-relative", threshold: 0.216 });
  });

  it("rejects insufficient, unstable and non-separated samples", () => {
    expect(buildEyeCalibration({ openSamples: [0.3] }).reason).toBe("insufficient-open-observations");
    expect(buildEyeCalibration({ openSamples: [0.15, 0.5, 0.2, 0.45, 0.18, 0.52, 0.2, 0.5, 0.16, 0.48] }).valid).toBe(false);
    expect(buildEyeCalibration({ openSamples: Array(10).fill(0.3), closedSamples: Array(4).fill(0.28) }).valid).toBe(false);
  });

  it("calculates median and median absolute deviation", () => {
    expect(median([1, 8, 2])).toBe(2);
    expect(median([1, 3, 5, 7])).toBe(4);
    expect(medianAbsoluteDeviation([1, 2, 3])).toBe(1);
  });
});
