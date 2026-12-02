import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CameraEmotion from './CameraEmotion';
import { AuthProvider } from '../context/AuthContext';

const { loadDetector, loadExpressions, detectAllFaces } = vi.hoisted(() => ({
  loadDetector: vi.fn().mockResolvedValue(undefined),
  loadExpressions: vi.fn().mockResolvedValue(undefined),
  detectAllFaces: vi.fn(),
}));

vi.mock('face-api.js', () => ({
  nets: {
    tinyFaceDetector: { isLoaded: true, loadFromUri: loadDetector },
    faceExpressionNet: { isLoaded: true, loadFromUri: loadExpressions },
    faceLandmark68Net: { isLoaded: false, loadFromUri: vi.fn() },
  },
  TinyFaceDetectorOptions: vi.fn(),
  detectAllFaces,
}));

const renderFocus = () => render(<AuthProvider><CameraEmotion /></AuthProvider>);

describe('Focus workspace monitoring privacy lifecycle', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('does not request camera permission before an active session and explicit consent', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    renderFocus();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(loadDetector).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByText(/camera-free session/i)).toBeInTheDocument();
  });

  it('requests video only after consent and stops the camera stream on unmount', async () => {
    const stop = vi.fn();
    const track = { stop, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const stream = { active: true, getTracks: () => [track] };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { unmount } = renderFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false, video: expect.any(Object) }));
    unmount();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('handles denied camera permission with an option to continue without monitoring', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    renderFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    expect(await screen.findByText(/camera permission was denied/i)).toBeInTheDocument();
    expect(screen.getByText(/camera-free session/i)).toBeInTheDocument();
  });
});
