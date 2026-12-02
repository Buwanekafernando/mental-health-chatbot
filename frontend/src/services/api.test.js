import { afterEach, describe, expect, it, vi } from 'vitest';

describe('API client', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('uses the configured API base URL and attaches the current bearer token', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.test');
    localStorage.setItem('token', 'test-token');
    const { default: api } = await import('./api');
    let requestConfig;
    await api.get('/private', {
      adapter: async (config) => {
        requestConfig = config;
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
      },
    });

    expect(requestConfig.baseURL).toBe('https://api.example.test');
    expect(requestConfig.headers.Authorization).toBe('Bearer test-token');
  });

  it('falls back to the local backend when no API URL is configured', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const { default: api } = await import('./api');
    expect(api.defaults.baseURL).toBe('http://localhost:8000');
  });

  it('clears a rejected token and broadcasts expiry on a 401', async () => {
    const { default: api } = await import('./api');
    localStorage.setItem('token', 'expired-token');
    const expiryHandler = vi.fn();
    window.addEventListener('auth:expired', expiryHandler);

    await expect(api.get('/private', {
      adapter: async (config) => {
        const error = new Error('Unauthorized');
        error.config = config;
        error.response = { status: 401, data: {}, headers: {}, config };
        throw error;
      },
    })).rejects.toThrow('Unauthorized');

    expect(localStorage.getItem('token')).toBeNull();
    expect(expiryHandler).toHaveBeenCalledOnce();
    window.removeEventListener('auth:expired', expiryHandler);
  });

  it('rejects network failures for callers to handle', async () => {
    const { default: api } = await import('./api');
    await expect(api.get('/health', { adapter: async () => { throw new Error('Network Error'); } }))
      .rejects.toThrow('Network Error');
  });
});
