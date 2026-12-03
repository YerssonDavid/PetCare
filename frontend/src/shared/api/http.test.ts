import { describe, expect, it, vi } from 'vitest';
import { ApiError, requestJson } from './http';

describe('requestJson', () => {
  it('sends JSON headers and parses a successful response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestJson('/pets', { method: 'POST', body: '{}' })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/pets',
      expect.objectContaining({
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      }),
    );
  });

  it('handles empty and malformed successful responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(new Response('invalid')),
    );
    await expect(requestJson('/empty')).resolves.toBeNull();
    await expect(requestJson('/invalid')).rejects.toThrow('no pudimos interpretar');
  });

  it.each([
    [403, '{}', 'Tu cuenta no tiene permiso'],
    [500, 'invalid', 'No pudimos completar la operación (500)'],
    [400, '{"title":"Datos inválidos"}', 'Datos inválidos'],
    [409, '{"detail":"Horario ocupado"}', 'Horario ocupado'],
  ])('reports server errors (%s)', async (status, body, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));
    await expect(requestJson('/failure')).rejects.toMatchObject({
      status,
      message: expect.stringContaining(message),
    });
  });

  it('distinguishes cancellation from network failure', async () => {
    const abort = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(abort).mockRejectedValueOnce(new Error('offline')),
    );
    await expect(requestJson('/cancel')).rejects.toBe(abort);
    await expect(requestJson('/offline')).rejects.toBeInstanceOf(ApiError);
  });
});
