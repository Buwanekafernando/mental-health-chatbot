import React, { useContext, useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AuthContext, { AuthProvider } from './AuthContext';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { post: vi.fn() } }));

const tokenFor = (payload) => `header.${btoa(JSON.stringify(payload))}.signature`;

function Probe() {
  const { user, login, loading } = useContext(AuthContext);
  const [message, setMessage] = useState('');
  return (
    <div>
      <span data-testid="state">{loading ? 'loading' : user || 'signed-out'}</span>
      <span>{message}</span>
      <button onClick={async () => {
        const result = await login('user@example.com', 'password');
        setMessage(result.message || 'success');
      }}>Login</button>
    </div>
  );
}

describe('authentication state', () => {
  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('loads a valid stored token and clears user state after token expiry', async () => {
    localStorage.setItem('token', tokenFor({ sub: 'user@example.com', exp: Date.now() / 1000 + 3600 }));
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(await screen.findByText('user@example.com')).toBeInTheDocument();

    act(() => window.dispatchEvent(new Event('auth:expired')));
    expect(screen.getByText('signed-out')).toBeInTheDocument();
  });

  it('returns a friendly message when login cannot reach the API', async () => {
    api.post.mockRejectedValueOnce(new Error('Network Error'));
    render(<AuthProvider><Probe /></AuthProvider>);
    await screen.findByText('signed-out');
    await act(async () => screen.getByRole('button', { name: 'Login' }).click());
    expect(api.post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'user@example.com', password: 'password',
    });
    expect(screen.getByText('Could not connect. Check your connection and try again.')).toBeInTheDocument();
  });
});
