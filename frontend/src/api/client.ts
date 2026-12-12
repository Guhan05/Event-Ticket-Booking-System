import { APIError } from '@/lib/errors'

export interface ApiClient {
  get<T>(path: string): Promise<T>
  post<T>(path: string, body?: unknown): Promise<T>
  put<T>(path: string, body?: unknown): Promise<T>
  del(path: string): Promise<void>
}

export function createApiClient(baseUrl: string, token?: string): ApiClient {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  async function request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    })

    if (!res.ok) {
      let errorBody: { error?: { code?: string; message?: string; details?: unknown } } = {}
      try {
        errorBody = (await res.json()) as { error?: { code?: string; message?: string } }
      } catch {
        // ignore parse errors
      }

      const err: APIError = new Error(errorBody.error?.message || `Request failed with status ${res.status}`)
      err.status = res.status
      err.code = errorBody.error?.code
      err.details = errorBody.error?.details
      throw err
    }

    if (res.status === 204) {
      return undefined as T
    }

    return res.json()
  }

  return {
    get: <T>(path: string) => request<T>(path, { method: 'GET' }),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
    del: (path: string) => request(path, { method: 'DELETE' }),
  }
}