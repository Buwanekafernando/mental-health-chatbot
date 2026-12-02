import { afterEach, describe, expect, it, vi } from 'vitest';

const { detector, expressions } = vi.hoisted(() => ({
  detector: { isLoaded: false, loadFromUri: vi.fn() },
  expressions: { isLoaded: false, loadFromUri: vi.fn() },
}));
vi.mock('face-api.js', () => ({ nets: { tinyFaceDetector: detector, faceExpressionNet: expressions, faceLandmark68Net: { isLoaded: false, loadFromUri: vi.fn() } } }));

describe('face model loading service', () => {
  afterEach(() => {
    detector.isLoaded = false;
    expressions.isLoaded = false;
    detector.loadFromUri.mockReset();
    expressions.loadFromUri.mockReset();
    vi.resetModules();
  });

  it('shares concurrent loads and resolves when required local assets are available', async () => {
    detector.loadFromUri.mockImplementation(async () => { detector.isLoaded = true; });
    expressions.loadFromUri.mockImplementation(async () => { expressions.isLoaded = true; });
    const service = await import('./faceModelService');
    const [first, second] = await Promise.all([service.loadFaceModels(), service.loadFaceModels()]);
    expect(first).toEqual({ landmarksAvailable: false });
    expect(second).toEqual(first);
    expect(detector.loadFromUri).toHaveBeenCalledOnce();
    expect(expressions.loadFromUri).toHaveBeenCalledOnce();
    expect(detector.loadFromUri).toHaveBeenCalledWith('/models');
  });

  it('reports a failed model load and allows a controlled retry', async () => {
    detector.loadFromUri.mockRejectedValueOnce(new Error('network details')).mockImplementationOnce(async () => { detector.isLoaded = true; });
    expressions.loadFromUri.mockImplementation(async () => { expressions.isLoaded = true; });
    const service = await import('./faceModelService');
    await expect(service.loadFaceModels()).rejects.toThrow(/local model files/i);
    await expect(service.loadFaceModels()).rejects.toThrow(/local model files/i);
    await expect(service.loadFaceModels({ retry: true })).resolves.toMatchObject({ landmarksAvailable: false });
  });
});
