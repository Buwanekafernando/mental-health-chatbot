import { describe, expect, it } from "vitest";
import { calculateMouthAspectRatio } from "./mouthAspectRatio";

const mouth = (height) => Array.from({ length: 20 }, (_, index) => ({ x: index, y: 0 })).map((point, index) => {
  const positions = { 12: { x: 0, y: 0 }, 13: { x: 1, y: -height }, 14: { x: 2, y: -height }, 15: { x: 3, y: -height }, 16: { x: 4, y: 0 }, 17: { x: 3, y: height }, 18: { x: 2, y: height }, 19: { x: 1, y: height } };
  return positions[index] ?? point;
});

describe("mouth aspect ratio", () => {
  it("calculates inner-mouth opening relative to mouth width", () => {
    expect(calculateMouthAspectRatio(mouth(0.5)).value).toBeCloseTo(0.25);
    expect(calculateMouthAspectRatio(mouth(1)).value).toBeCloseTo(0.5);
  });

  it("rejects malformed or degenerate mouth landmarks", () => {
    expect(calculateMouthAspectRatio([]).valid).toBe(false);
    expect(calculateMouthAspectRatio(mouth(1).map((point) => ({ ...point, y: NaN }))).valid).toBe(false);
    expect(calculateMouthAspectRatio(mouth(1).map((point) => ({ ...point, x: 1 }))).reason).toBe("degenerate-mouth-geometry");
  });
});
