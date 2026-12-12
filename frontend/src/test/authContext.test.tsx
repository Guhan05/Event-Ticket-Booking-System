import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import type { User } from '@/types'

const ADMIN_USER: User = {
  id: '1',
  email: 'admin@example.com',
  full_name: 'Admin User',
  role: 'admin',
  created_at: '2026-01-01T00:00:00Z',
}

const USER: User = {
  id: '2',
  email: 'user@example.com',
  full_name: 'Normal User',
  role: 'user',
  created_at: '2026-01-01T00:00:00Z',
}

const createClientMock = () => ({
  get: vi.fn().mockResolvedValue(USER),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
})

const clientMock = createClientMock()

vi.mock('../api/client', () => ({
  API_BASE_URL: 'http://localhost:8000',
  createApiClient: vi.fn(() => clientMock),
  createAuthedApiClient: vi.fn(() => clientMock),
}))

const TestComponent = () => {
  const { token, user, login, logout, isAdmin, isAuthenticated, api } = useAuth()
  return (
    <div>
      <div data-testid="token">{token ?? 'none'}</div>
      <div data-testid="user">{user?.email ?? 'none'}</div>
      <div data-testid="is-admin">{String(isAdmin)}</div>
      <div data-testid="is-authenticated">{String(isAuthenticated)}</div>
      <div data-testid="api-type">{typeof api.get}</div>
      <button onClick={() => login('tok', USER)}>Login as user</button>
      <button onClick={() => login('tok', ADMIN_USER)}>Login as admin</button>
      <button onClick={() => logout()}>Logout</button>
    </div>
  )
}

const renderProvider = () =>
  render(
    <AuthProvider>
      <TestComponent />
    </AuthProvider>,
  )

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clientMock.get.mockResolvedValue(USER)
    sessionStorage.clear()
  })

  afterEach(() => {
    sessionStorage.clear()
  })

  it('stores token and user on login and reports the role', async () => {
    // The profile refresh (fetchUser) resolves the same user that logged in.
    clientMock.get.mockResolvedValue(ADMIN_USER)
    renderProvider()

    await act(async () => {
      screen.getByText('Login as admin').click()
    })

    expect(sessionStorage.getItem('token')).toBe('tok')
    expect(screen.getByTestId('token').textContent).toBe('tok')
    expect(screen.getByTestId('user').textContent).toBe('admin@example.com')
    expect(screen.getByTestId('is-admin').textContent).toBe('true')
    expect(screen.getByTestId('is-authenticated').textContent).toBe('true')
  })

  it('reports non-admin roles as non-admin', async () => {
    renderProvider()

    await act(async () => {
      screen.getByText('Login as user').click()
    })

    expect(screen.getByTestId('is-admin').textContent).toBe('false')
  })

  it('clears the session on logout', async () => {
    sessionStorage.setItem('token', 'old-token')
    sessionStorage.setItem('user', JSON.stringify(USER))

    renderProvider()

    // Let the initial token validation settle before logging out.
    await act(async () => {
      await Promise.resolve()
    })
    await act(async () => {
      screen.getByText('Logout').click()
    })

    expect(sessionStorage.getItem('token')).toBeNull()
    expect(sessionStorage.getItem('user')).toBeNull()
    expect(screen.getByTestId('token').textContent).toBe('none')
    expect(screen.getByTestId('user').textContent).toBe('none')
  })

  it('drops an invalid stored token after validating it with /api/auth/me', async () => {
    sessionStorage.setItem('token', 'stale-token')
    clientMock.get.mockRejectedValue(Object.assign(new Error('nope'), { status: 401 }))

    renderProvider()

    await act(async () => {
      await Promise.resolve()
    })

    expect(clientMock.get).toHaveBeenCalledWith('/api/auth/me')
    expect(screen.getByTestId('token').textContent).toBe('none')
  })

  it('exposes an api client created from the stored token', () => {
    sessionStorage.setItem('token', 'stored-token')
    renderProvider()
    expect(screen.getByTestId('api-type').textContent).toBe('function')
  })
})