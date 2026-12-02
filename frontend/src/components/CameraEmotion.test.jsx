import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CameraEmotion from './CameraEmotion';

const { loadDetector, loadExpressions } = vi.hoisted(() => ({
  loadDetector: vi.fn().mockResolvedValue(undefined),
  loadExpressions: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('face-api.js', () => ({
  nets: {
    tinyFaceDetector: { loadFromUri: loadDetector },
    faceExpressionNet: { loadFromUri: loadExpressions },
  },
  TinyFaceDetectorOptions: vi.fn(),
  detectSingleFace: vi.fn(),
}));

describe('CameraEmotion privacy gate', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('does not request camera permission by default', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    render(<CameraEmotion />);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(loadDetector).not.toHaveBeenCalled();
  });

  it('stops the stream and detection timer when the opted-in monitor unmounts', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
      configurable: true,
      get() { return this._testStream; },
      set(value) { this._testStream = value; },
    });

    const intervalSpy = vi.spyOn(window, 'setInterval');
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
    const { unmount } = render(<CameraEmotion sessionActive cameraConsent />);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    const detectionIntervalIndex = intervalSpy.mock.calls.findIndex(([, delay]) => delay === 3000);
    const detectionInterval = intervalSpy.mock.results[detectionIntervalIndex]?.value;
    expect(detectionInterval).toBeDefined();
    unmount();
    expect(stop).toHaveBeenCalledOnce();
    expect(clearIntervalSpy).toHaveBeenCalledWith(detectionInterval);
  });
});
