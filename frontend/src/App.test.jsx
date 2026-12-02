import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import api from './services/api';

vi.mock('face-api.js', () => ({
  nets: {
    tinyFaceDetector: { loadFromUri: vi.fn() },
    faceExpressionNet: { loadFromUri: vi.fn() },
  },
  TinyFaceDetectorOptions: vi.fn(),
  detectSingleFace: vi.fn(),
}));

const tokenFor = (payload) => `header.${btoa(JSON.stringify(payload))}.signature`;

function openRoute(path) {
  localStorage.setItem('token', tokenFor({ sub: 'student@example.com', exp: Date.now() / 1000 + 3600 }));
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('FocusMind application routes', () => {
  let getUserMedia;

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.pushState({}, '', '/');
    vi.clearAllMocks();
  });

  it('shows protected navigation and honest dashboard empty states without starting the camera', () => {
    getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    openRoute('/dashboard');

    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Focus Workspace' })).toHaveAttribute('href', '/focus');
    expect(screen.getByRole('heading', { name: /welcome, student@example.com/i })).toBeInTheDocument();
    expect(screen.getByText(/session summaries will appear/i)).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('keeps camera off when Focus Workspace mounts without session state or consent', () => {
    getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    const post = vi.spyOn(api, 'post');
    openRoute('/focus');

    expect(screen.getByText(/camera is disabled until an active study session and camera consent/i)).toBeInTheDocument();
    expect(screen.getByText(/no timer or session is running/i)).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('redirects retired chatbot paths to the Well-being Center', () => {
    openRoute('/chat');
    expect(screen.getByRole('heading', { name: 'Well-being Center' })).toBeInTheDocument();
    expect(screen.queryByText(/type your message/i)).not.toBeInTheDocument();
  });

  it('shows all planned application routes and supports category navigation', () => {
    openRoute('/tasks');
    expect(screen.getByRole('heading', { name: 'Task Manager' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Well-being Center' }));
    expect(screen.getByRole('heading', { name: 'Well-being Center' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Study habits' }));
    expect(screen.getByText('Break work into steps')).toBeInTheDocument();
    expect(screen.queryByText('Have some water')).not.toBeInTheDocument();
  });

  it('provides a page foundation at every planned route', () => {
    const routes = [
      ['/dashboard', /welcome, student@example.com/i],
      ['/focus', 'Focus Workspace'],
      ['/tasks', 'Task Manager'],
      ['/planner', 'Study Planner'],
      ['/analytics', 'Study Analytics'],
      ['/sessions', 'Session History'],
      ['/wellbeing', 'Well-being Center'],
      ['/settings', 'Settings'],
    ];
    routes.forEach(([path, heading]) => {
      const view = openRoute(path);
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
      view.unmount();
    });
  });
});
