import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError } from './client';

describe('api client', () => {
  const fetchSpy = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchSpy.mockReset();
    vi.stubGlobal('fetch', fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends Authorization header when token is provided and parses JSON', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const data = await api.get<{ ok: boolean }>('/test', { token: 'my-jwt' });
    expect(data).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/test$/),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer my-jwt' }) as Record<string, string>,
      })
    );
  });

  it('serializes JSON body and sets Content-Type on POST', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    await api.post('/items', { body: { name: 'Pomade' } });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/items$/),
      expect.objectContaining({
        method: 'POST',
        body: '{"name":"Pomade"}',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }) as Record<string, string>,
      })
    );
  });

  it('returns undefined on 204 No Content', async () => {
    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const result = await api.del('/items/1');
    expect(result).toBeUndefined();
  });

  it('returns plain text when content-type is not JSON', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('pong', { status: 200, headers: { 'content-type': 'text/plain' } }));
    const result = await api.get<string>('/auth/ping');
    expect(result).toBe('pong');
  });

  it('throws ApiError with status and response text on failure', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('Forbidden', { status: 403, statusText: 'Forbidden' }));
    await expect(api.get('/admin/users')).rejects.toThrow(ApiError);
  });
});
