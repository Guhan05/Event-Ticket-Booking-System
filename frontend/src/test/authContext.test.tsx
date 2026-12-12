import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen } from '@testing-library/react'
import { AuthProvider, useAuth } from '../context/AuthContext'

vi.mock('../api/client', () => ({
  createApiClient: vi.fn(() => ({
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  })),
}))

const TestComponent = () => {
  const { token, login, logout, user } = useAuth()
  return (
    <div>
      <div data-testid="token">{token ?? 'none'}</div>
      <div data-testid="user">{user?.email ?? 'none'}</div>
      <button onClick={() => login('tok', { id: '1', email: 'a@b.com', full_name: 'A', role: 'user', created_at: 'x' })}>Login</button>
      <button onClick={() => logout()}>Logout</button>
    </div>
  )
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('stores token on login', async () => {
    const { createApiClient } = await import('../api/client')
    vi.mocked(createApiClient).mockReturnValue({
      post: vi.fn().mockResolvedValue({
        access_token: 'tok-123',
        token_type: 'bearer',
        expires_in: 900,
      }),
      get: vi.fn().mockResolvedValue({
        id: '1',
        email: 'a@b.com',
        full_name: 'A',
        role: 'user',
        created_at: 'x',
      }),
      put: vi.fn(),
      del: vi.fn(),
    })

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    )

    fireEvent.click(screen.getByText('Login'))

    expect(sessionStorage.getItem('token')).toBe('tok')
    expect(screen.getByTestId('token').textContent).toBe('tok')
    expect(screen.getByTestId('user').textContent).toBe('a@b.com')
  })

  it('clears session on logout', () => {
    sessionStorage.setItem('token', 'old-token')
    sessionStorage.setItem('user', JSON.stringify({ id: '1', email: 'a@b.com' }))

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    )

    fireEvent.click(screen.getByText('Logout'))

    expect(sessionStorage.getItem('token')).toBeNull()
    expect(sessionStorage.getItem('user')).toBeNull()
    expect(screen.getByTestId('token').textContent).toBe('none')
    expect(screen.getByTestId('user').textContent).toBe('none')
  })
})