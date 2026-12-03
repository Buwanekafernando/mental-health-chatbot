import { pointDistance } from "./eyeAspectRatio";

// face-api.js mouth points are the 20 standard 68-point positions (48-67).
// The inner mouth is points 60-67, indexed 12-19 within this group.
export function calculateMouthAspectRatio(points, { minimumHorizontalDistance = 1 } = {}) {
  if (!Array.isArray(points) || points.length !== 20 || points.some((point) => !Number.isFinite(point?.x) || !Number.isFinite(point?.y))) {
    return { valid: false, value: null, reason: "invalid-mouth-landmarks" };
  }
  const width = pointDistance(points[12], points[16]);
  const vertical = [pointDistance(points[13], points[19]), pointDistance(points[14], points[18]), pointDistance(points[15], points[17])];
  if (width === null || width < minimumHorizontalDistance || vertical.some((distance) => distance === null)) {
    return { valid: false, value: null, reason: "degenerate-mouth-geometry" };
  }
  const value = vertical.reduce((sum, distance) => sum + distance, 0) / (3 * width);
  return Number.isFinite(value) && value >= 0 && value <= 3
    ? { valid: true, value, reason: null }
    : { valid: false, value: null, reason: "out-of-range-mar" };
}
