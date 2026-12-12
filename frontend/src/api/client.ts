import { APIError } from '@/lib/errors'

/**
 * Base URL of the FastAPI backend, configured via VITE_API_URL.
 *
 * - unset in development -> local backend (uvicorn on port 8000)
 * - unset in production  -> same origin (the host that serves the bundle
 *   reverse-proxies /api to the backend, so the browser never makes a
 *   cross-origin request and no CORS configuration is needed)
 * - set                 -> used verbatim
 */
const configuredBaseUrl = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').trim()

export const API_BASE_URL: string = configuredBaseUrl
  ? configuredBaseUrl
  : import.meta.env.DEV
    ? 'http://localhost:8000'
    : typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:8000'

export interface ApiClient {
  get<T>(path: string): Promise<T>
  post<T>(path: string, body?: unknown): Promise<T>
  put<T>(path: string, body?: unknown): Promise<T>
  del(path: string): Promise<void>
}

export interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: unknown }
}

/**
 * Create a typed JSON API client.
 *
 * @param baseUrl Backend origin, e.g. "https://api.example.com".
 * @param token   Access token sent as `Authorization: Bearer <token>`.
 */
export function createApiClient(baseUrl: string, token?: string): ApiClient {
  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) ?? {}),
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    let res: Response
    try {
      res = await fetch(`${baseUrl}${path}`, { ...options, headers })
    } catch {
      // Network failure, DNS failure or a blocked (CORS) request.
      throw new APIError(
        'Cannot reach the server. Please check your connection and try again.',
        undefined,
        'NETWORK_ERROR',
      )
    }

    if (!res.ok) {
      let errorBody: ApiErrorBody = {}
      try {
        errorBody = (await res.json()) as ApiErrorBody
      } catch {
        // Non-JSON error body (proxy, HTML page, ...)
      }
      throw new APIError(
        errorBody.error?.message || `Request failed with status ${res.status}`,
        res.status,
        errorBody.error?.code,
        errorBody.error?.details,
      )
    }

    if (res.status === 204) {
      return undefined as T
    }

    return (await res.json()) as T
  }

  return {
    get: <T>(path: string) => request<T>(path, { method: 'GET' }),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'PUT',
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    del: (path: string) => request(path, { method: 'DELETE' }),
  }
}

/** Client without an access token (register/login are public endpoints). */
export function createPublicApiClient(): ApiClient {
  return createApiClient(API_BASE_URL)
}

/** Client authenticated with the given access token. */
export function createAuthedApiClient(token: string): ApiClient {
  return createApiClient(API_BASE_URL, token)
}