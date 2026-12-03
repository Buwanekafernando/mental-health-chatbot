import { afterEach, describe, expect, it, vi } from 'vitest';

const { detector, expressions, landmarks } = vi.hoisted(() => ({
  detector: { isLoaded: false, loadFromUri: vi.fn() },
  expressions: { isLoaded: false, loadFromUri: vi.fn() },
  landmarks: { isLoaded: false, loadFromUri: vi.fn() },
}));
vi.mock('face-api.js', () => ({ nets: { tinyFaceDetector: detector, faceExpressionNet: expressions, faceLandmark68Net: landmarks } }));

describe('face model loading service', () => {
  afterEach(() => {
    detector.isLoaded = false;
    expressions.isLoaded = false;
    landmarks.isLoaded = false;
    detector.loadFromUri.mockReset();
    expressions.loadFromUri.mockReset();
    landmarks.loadFromUri.mockReset();
    vi.resetModules();
  });

  it('shares concurrent loads and resolves when required local assets are available', async () => {
    detector.loadFromUri.mockImplementation(async () => { detector.isLoaded = true; });
    expressions.loadFromUri.mockImplementation(async () => { expressions.isLoaded = true; });
    landmarks.loadFromUri.mockImplementation(async () => { landmarks.isLoaded = true; });
    const service = await import('./faceModelService');
    const [first, second] = await Promise.all([service.loadFaceModels(), service.loadFaceModels()]);
    expect(first).toMatchObject({ coreReady: true, detector: 'ready', expressions: 'ready', landmarks: 'ready', landmarksAvailable: true });
    expect(second).toEqual(first);
    expect(detector.loadFromUri).toHaveBeenCalledOnce();
    expect(expressions.loadFromUri).toHaveBeenCalledOnce();
    expect(landmarks.loadFromUri).toHaveBeenCalledOnce();
    expect(detector.loadFromUri).toHaveBeenCalledWith('/models');
  });

  it('keeps expression monitoring available when landmark loading fails and retries landmarks', async () => {
    detector.loadFromUri.mockImplementation(async () => { detector.isLoaded = true; });
    expressions.loadFromUri.mockImplementation(async () => { expressions.isLoaded = true; });
    landmarks.loadFromUri.mockRejectedValueOnce(new Error('load details')).mockImplementationOnce(async () => { landmarks.isLoaded = true; });
    const service = await import('./faceModelService');
    await expect(service.loadFaceModels()).resolves.toMatchObject({ coreReady: true, detector: 'ready', expressions: 'ready', landmarks: 'failed', landmarksAvailable: false });
    await expect(service.loadFaceModels({ retry: true })).resolves.toMatchObject({ landmarks: 'ready', landmarksAvailable: true });
    expect(detector.loadFromUri).toHaveBeenCalledOnce();
    expect(landmarks.loadFromUri).toHaveBeenCalledTimes(2);
  });

  it('reports required detector failure and retries core models', async () => {
    detector.loadFromUri.mockRejectedValueOnce(new Error('private fetch details')).mockImplementationOnce(async () => { detector.isLoaded = true; });
    expressions.loadFromUri.mockImplementation(async () => { expressions.isLoaded = true; });
    landmarks.loadFromUri.mockImplementation(async () => { landmarks.isLoaded = true; });
    const service = await import('./faceModelService');
    await expect(service.loadFaceModels()).rejects.toThrow(/face detector model could not be loaded/i);
    expect(service.getFaceModelState().detector).toBe('failed');
    await expect(service.loadFaceModels({ retry: true })).resolves.toMatchObject({ coreReady: true, landmarksAvailable: true });
    expect(detector.loadFromUri).toHaveBeenCalledTimes(2);
  });
});
