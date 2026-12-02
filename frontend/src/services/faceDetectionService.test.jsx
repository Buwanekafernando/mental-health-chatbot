import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectFaces, extractLandmarkGroups, normalizeProbabilities } from './faceDetectionService';

const { detectAllFaces } = vi.hoisted(() => ({ detectAllFaces: vi.fn() }));
vi.mock('face-api.js', () => ({
  detectAllFaces,
  TinyFaceDetectorOptions: vi.fn(),
}));

const probabilities = { happy: 0.8, neutral: 0.05, sad: 0.03, angry: 0.03, fearful: 0.03, surprised: 0.03, disgusted: 0.03 };
const detection = (score = 0.9, expressions = probabilities) => ({ detection: { score, box: { x: 30, y: 20, width: 120, height: 120 } }, expressions });

describe('face detection result validation', () => {
  afterEach(() => vi.clearAllMocks());

  it('returns waiting state before a video frame is ready', async () => {
    expect(await detectFaces({ readyState: 0 })).toMatchObject({ status: 'waiting', faceCount: 0 });
  });

  it('handles no-face and multiple-face results without expression observations', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [] });
    expect(await detectFaces(video)).toMatchObject({ status: 'no-face', faceCount: 0 });
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [detection(), detection()] });
    expect(await detectFaces(video)).toMatchObject({ status: 'multiple-faces', faceCount: 2, observations: [] });
  });

  it('filters low-confidence faces and returns canonical expression probabilities', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [detection(0.4)] });
    expect(await detectFaces(video)).toMatchObject({ status: 'uncertain', detectionConfidence: 0.4 });
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [detection()] });
    const result = await detectFaces(video, { now: 123 });
    expect(result).toMatchObject({ status: 'face-detected', candidateExpression: 'happy', expressionConfidence: 0.8, timestamp: 123 });
    expect(result.observations).toHaveLength(1);
    expect(normalizeProbabilities({ ...probabilities, happy: Infinity })).toBeNull();
    expect(normalizeProbabilities({ happy: 0, neutral: 0, sad: 0, angry: 0, fearful: 0, surprised: 0, disgusted: 0 })).toBeNull();
  });

  it('extracts reusable 68 point landmark groups only when present', () => {
    const points = Array.from({ length: 68 }, (_, index) => index);
    const landmarks = { positions: points, getJawOutline: () => points.slice(0, 17), getLeftEye: () => points.slice(36, 42), getRightEye: () => points.slice(42, 48), getMouth: () => points.slice(48), getNose: () => points.slice(27, 36) };
    expect(extractLandmarkGroups(landmarks)).toMatchObject({ jaw: points.slice(0, 17), leftEye: points.slice(36, 42), rightEye: points.slice(42, 48) });
    expect(extractLandmarkGroups({ positions: [] })).toBeNull();
  });
});
