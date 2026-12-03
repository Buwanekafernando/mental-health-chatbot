import { describe, expect, it } from 'vitest';
import { mirrorFaceBox, mirrorLandmarkPoint } from './landmarkOverlay';

describe('mirrored camera overlay coordinates', () => {
  it('mirrors points and bounding boxes within the source video coordinate space', () => {
    expect(mirrorLandmarkPoint({ x: 100, y: 50 }, 640)).toEqual({ x: 540, y: 50 });
    expect(mirrorFaceBox({ x: 100, y: 50, width: 200, height: 180 }, 640)).toEqual({ x: 340, y: 50, width: 200, height: 180 });
  });
});
