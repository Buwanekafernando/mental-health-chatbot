import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CameraEmotion from './CameraEmotion';
import { AuthProvider } from '../context/AuthContext';
import api from '../services/api';
import { NotificationProvider } from '../context/NotificationContext';
import { StudySessionProvider } from '../context/StudySessionContext';
import { MemoryRouter } from 'react-router-dom';

const { loadDetector, loadExpressions, loadLandmarks, detectAllFaces } = vi.hoisted(() => ({
  loadDetector: vi.fn().mockResolvedValue(undefined),
  loadExpressions: vi.fn().mockResolvedValue(undefined),
  loadLandmarks: vi.fn().mockImplementation(async () => { return undefined; }),
  detectAllFaces: vi.fn(),
}));

vi.mock('face-api.js', () => ({
  nets: {
    tinyFaceDetector: { isLoaded: true, loadFromUri: loadDetector },
    faceExpressionNet: { isLoaded: true, loadFromUri: loadExpressions },
    faceLandmark68Net: { isLoaded: false, loadFromUri: loadLandmarks },
  },
  TinyFaceDetectorOptions: vi.fn(),
  detectAllFaces,
}));

const renderFocus = () => render(<MemoryRouter><AuthProvider><NotificationProvider><StudySessionProvider><CameraEmotion /></StudySessionProvider></NotificationProvider></AuthProvider></MemoryRouter>);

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
    const post = vi.spyOn(api, 'post');
    const { unmount } = renderFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false, video: expect.any(Object) }));
    expect(post).not.toHaveBeenCalled();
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

  it('stops camera tracks when a session is paused or completed', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Pause Session' }));
    await waitFor(() => expect(stop).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Resume Session' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
    unmount();
  });

  it('stops camera tracks on logout and when the tab becomes hidden', async () => {
    const stop = vi.fn();
    const track = { stop, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const stream = { active: true, getTracks: () => [track] };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { unmount } = renderFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce());
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(stop).toHaveBeenCalledOnce());
    expect(screen.queryByRole('checkbox', { name: /i consent to enable camera monitoring/i })).not.toBeInTheDocument();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(getUserMedia).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Resume Session' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('checkbox', { name: /i consent to enable camera monitoring/i }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    window.dispatchEvent(new Event('auth:logout'));
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(2));
    unmount();
  });
});
