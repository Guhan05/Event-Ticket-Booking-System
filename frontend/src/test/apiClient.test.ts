import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createApiClient } from '../api/client'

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
      new Response(JSON.stringify({ ok: true }), { status: 200 })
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
      })
    )
  })

  it('includes Content-Type header for JSON requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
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
      })
    )
  })

  it('throws on non-ok responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'INVALID_CREDENTIALS' } }), {
        status: 401,
      })
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'bad-token')
    await expect(client.post('/auth/login', { email: 'a', password: 'b' })).rejects.toMatchObject({
      status: 401,
    })
  })

  it('parses JSON response bodies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: 1 } }), { status: 200 })
    )
    globalThis.fetch = fetchMock

    const client = createApiClient(baseUrl, 'token')
    const result = await client.get('/test')
    expect(result).toEqual({ data: { id: 1 } })
  })
})