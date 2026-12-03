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

  it('accepts loaded local image and canvas sources with their actual dimensions', async () => {
    const canvas = { width: 640, height: 480 };
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [] });
    expect(await detectFaces(canvas)).toMatchObject({ status: 'no-face', faceCount: 0 });
    expect(detectAllFaces).toHaveBeenCalledWith(canvas, expect.anything());
    expect(await detectFaces({ naturalWidth: 0, naturalHeight: 0 })).toMatchObject({ status: 'waiting' });
  });

  it('handles no-face and multiple-face results without expression observations', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [] });
    expect(await detectFaces(video)).toMatchObject({ status: 'no-face', faceCount: 0 });
    detectAllFaces.mockReturnValueOnce({ withFaceExpressions: async () => [detection(), detection()] });
    expect(await detectFaces(video)).toMatchObject({ status: 'multiple-faces', faceCount: 2, observations: [] });
  });

  it('uses one chained face-api task for landmarks and expressions', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    const points = Array.from({ length: 68 }, (_, index) => ({ x: index + 1, y: index + 2 }));
    const landmarks = { positions: points, getJawOutline: () => points.slice(0, 17), getLeftEyeBrow: () => points.slice(17, 22), getRightEyeBrow: () => points.slice(22, 27), getLeftEye: () => points.slice(36, 42), getRightEye: () => points.slice(42, 48), getMouth: () => points.slice(48), getNose: () => points.slice(27, 36) };
    const expressionTask = { withFaceExpressions: vi.fn().mockResolvedValue([{ ...detection(), landmarks }]) };
    const detectionTask = { withFaceLandmarks: vi.fn().mockReturnValue(expressionTask), withFaceExpressions: vi.fn() };
    detectAllFaces.mockReturnValueOnce(detectionTask);
    const result = await detectFaces(video, { includeLandmarks: true });
    expect(detectionTask.withFaceLandmarks).toHaveBeenCalledWith(false);
    expect(expressionTask.withFaceExpressions).toHaveBeenCalledOnce();
    expect(detectAllFaces).toHaveBeenCalledOnce();
    expect(result.landmarks.leftEye).toHaveLength(6);
    expect(result.landmarks.rightEye).toHaveLength(6);
    expect(result.landmarks.mouth).toHaveLength(20);
    expect(result.landmarks.leftEyebrow).toHaveLength(5);
  });

  it('supports higher-frequency landmark inference without running expression classification', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    const points = Array.from({ length: 68 }, (_, index) => ({ x: index + 1, y: index + 2 }));
    const landmarks = { positions: points, getJawOutline: () => points.slice(0, 17), getLeftEyeBrow: () => points.slice(17, 22), getRightEyeBrow: () => points.slice(22, 27), getLeftEye: () => points.slice(36, 42), getRightEye: () => points.slice(42, 48), getMouth: () => points.slice(48), getNose: () => points.slice(27, 36) };
    const task = { withFaceExpressions: vi.fn(), run: vi.fn() };
    const landmarkTask = { withFaceExpressions: vi.fn(), run: vi.fn().mockResolvedValue([{ ...detection(), landmarks }]) };
    task.withFaceLandmarks = vi.fn().mockReturnValue(landmarkTask);
    detectAllFaces.mockReturnValueOnce(task);
    const result = await detectFaces(video, { includeLandmarks: true, includeExpressions: false });
    expect(task.withFaceLandmarks).toHaveBeenCalledWith(false);
    expect(landmarkTask.withFaceExpressions).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'face-detected', expressionsAnalyzed: false, landmarks: expect.any(Object) });
  });

  it('retains landmark observations if the less-frequent expression pass fails', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    const points = Array.from({ length: 68 }, (_, index) => ({ x: index + 1, y: index + 2 }));
    const landmarks = { positions: points, getJawOutline: () => points.slice(0, 17), getLeftEyeBrow: () => points.slice(17, 22), getRightEyeBrow: () => points.slice(22, 27), getLeftEye: () => points.slice(36, 42), getRightEye: () => points.slice(42, 48), getMouth: () => points.slice(48), getNose: () => points.slice(27, 36) };
    const expressionTask = { withFaceExpressions: vi.fn().mockRejectedValue(new Error('expression failure')) };
    const fallbackLandmarks = { run: vi.fn().mockResolvedValue([{ ...detection(), landmarks }]) };
    detectAllFaces
      .mockReturnValueOnce({ withFaceLandmarks: vi.fn().mockReturnValue(expressionTask) })
      .mockReturnValueOnce({ withFaceLandmarks: vi.fn().mockReturnValue(fallbackLandmarks) });
    const result = await detectFaces(video, { includeLandmarks: true, includeExpressions: true });
    expect(result).toMatchObject({ status: 'face-detected', expressionsAnalyzed: false, landmarks: expect.any(Object) });
    expect(result.expressionError).toMatch(/eye landmark monitoring can continue/i);
    expect(result.observations).toEqual([]);
  });

  it('falls back to expression-only detection if landmark inference throws', async () => {
    const video = { readyState: 2, videoWidth: 640, videoHeight: 480 };
    detectAllFaces
      .mockReturnValueOnce({ withFaceLandmarks: () => { throw new Error('landmark failure'); } })
      .mockReturnValueOnce({ withFaceExpressions: async () => [detection()] });
    const result = await detectFaces(video, { includeLandmarks: true });
    expect(result.status).toBe('face-detected');
    expect(result.candidateExpression).toBe('happy');
    expect(result.landmarks).toBeNull();
    expect(result.landmarkError).toMatch(/expression monitoring remains available/i);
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
    const points = Array.from({ length: 68 }, (_, index) => ({ x: index + 1, y: index + 2 }));
    const landmarks = { positions: points, getJawOutline: () => points.slice(0, 17), getLeftEyeBrow: () => points.slice(17, 22), getRightEyeBrow: () => points.slice(22, 27), getLeftEye: () => points.slice(36, 42), getRightEye: () => points.slice(42, 48), getMouth: () => points.slice(48), getNose: () => points.slice(27, 36) };
    expect(extractLandmarkGroups(landmarks)).toMatchObject({ jaw: points.slice(0, 17), leftEye: points.slice(36, 42), rightEye: points.slice(42, 48), mouth: points.slice(48) });
    expect(extractLandmarkGroups({ positions: [] })).toBeNull();
    expect(extractLandmarkGroups({ ...landmarks, getMouth: () => [{ x: NaN, y: 0 }] })).toBeNull();
  });
});
