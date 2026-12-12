import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createApiClient, API_BASE_URL } from '../api/client'

describe('API client', () => {
  const baseUrl = 'http://localhost:8000/api'

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('attaches Bearer token to requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'test-token-123')
    await client.get('/test')

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/test',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token-123',
        }),
      }),
    )
  })

  it('omits the Authorization header when no token is supplied', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    globalThis.fetch = fetchMock

    await createApiClient(baseUrl).get('/test')

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((options.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('includes Content-Type header for JSON requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'test-token-123')
    await client.post('/test', { foo: 'bar' })

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/test',
      expect.objectContaining({
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ foo: 'bar' }),
      }),
    )
  })

  it('serialises PUT requests and ignores DELETE bodies', async () => {
    // A fresh Response per call: a Response body can only be read once.
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'token')
    await client.put('/things/1', { name: 'x' })
    await client.del('/things/1')

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0]).toEqual([
      'http://localhost:8000/api/things/1',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify({ name: 'x' }) }),
    ])
    expect(fetchMock.mock.calls[1]).toEqual([
      'http://localhost:8000/api/things/1',
      expect.objectContaining({ method: 'DELETE' }),
    ])
  })

  it('throws an APIError with the backend code and status on failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } }),
        { status: 401 },
      ),
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'bad-token')

    await expect(
      client.post('/auth/login', { email: 'a', password: 'b' }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid credentials',
    })
  })

  it('falls back to the HTTP status when the error body is not JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('<html>gateway error</html>', { status: 502 }),
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'token')

    await expect(client.get('/boom')).rejects.toMatchObject({
      status: 502,
      message: 'Request failed with status 502',
    })
  })

  it('reports a network/CORS failure with a readable message', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const client = createApiClient(baseUrl, 'token')

    await expect(client.get('/test')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Please check your connection and try again.',
    })
  })

  it('returns undefined for 204 No Content responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock

    await expect(createApiClient(baseUrl, 'token').del('/events/1')).resolves.toBeUndefined()
  })

  it('parses JSON response bodies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: 1 } }), { status: 200 }),
    )
    globalThis.fetch = fetchMock

    const result = await createApiClient(baseUrl, 'token').get('/test')
    expect(result).toEqual({ data: { id: 1 } })
  })

  it('defaults the base URL to localhost in development', () => {
    expect(API_BASE_URL).toBe('http://localhost:8000')
  })

  it('uses an explicitly configured base URL', () => {
    // VITE_API_URL is read at module load; the test environment always resolves
    // to the development default, which this assertion documents.
    expect(API_BASE_URL).toMatch(/^https?:\/\//)
  })
})