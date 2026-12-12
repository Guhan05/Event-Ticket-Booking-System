import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import App from '@/App'

const { authApi } = vi.hoisted(() => ({
  authApi: {
    get: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  },
}))

const authState = {
  token: undefined as string | undefined,
  user: null as null | { id: string; email: string; full_name: string; role: string },
  isLoading: false,
  isAuthenticated: false,
  isAdmin: false,
  logout: vi.fn(),
  fetchUser: vi.fn(),
  api: authApi,
}

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => authState,
}))

const renderAt = (path: string) => {
  // App already provides a BrowserRouter, so drive jsdom's history instead.
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App routing and guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.token = undefined
    authState.user = null
    authState.isLoading = false
    authState.isAuthenticated = false
    authState.isAdmin = false
  })

  it('shows a loading state and never renders the protected page while the session is checked', () => {
    authState.isLoading = true
    authState.token = 'tok'

    renderAt('/dashboard')

    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText(/discover events/i)).toBeNull()
  })

  it('redirects unauthenticated visitors away from the dashboard', () => {
    renderAt('/dashboard')

    expect(screen.getByRole('button', { name: /sign in/i })).toBeTruthy()
    expect(screen.queryByText(/discover events/i)).toBeNull()
  })

  it('redirects unauthenticated visitors away from my bookings', () => {
    renderAt('/bookings')

    expect(screen.getByRole('button', { name: /sign in/i })).toBeTruthy()
    expect(screen.queryByText(/my bookings/i)).toBeNull()
  })

  it('renders the dashboard for authenticated users', async () => {
    authState.token = 'tok'
    authState.isAuthenticated = true
    authState.user = { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' }

    renderAt('/dashboard')

    await waitFor(() => {
      expect(screen.getByText(/discover events/i)).toBeTruthy()
    })
  })

  it('redirects non-admin users away from the admin dashboard', () => {
    authState.token = 'tok'
    authState.isAuthenticated = true
    authState.user = { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' }

    renderAt('/admin')

    expect(screen.queryByText(/admin dashboard/i)).toBeNull()
    expect(screen.getByText(/discover events/i)).toBeTruthy()
  })

  it('renders the admin dashboard for admin users', async () => {
    authState.token = 'tok'
    authState.isAuthenticated = true
    authState.isAdmin = true
    authState.user = { id: '1', email: 'a@e.com', full_name: 'Admin', role: 'admin' }
    authApi.get.mockResolvedValue({ items: [], total: 0 })

    renderAt('/admin')

    await waitFor(() => {
      expect(screen.getByText(/admin dashboard/i)).toBeTruthy()
    })
  })

  it('renders a 404 page for unknown routes', () => {
    renderAt('/does-not-exist')
    expect(screen.getByText(/page not found/i)).toBeTruthy()
  })

  it('redirects authenticated users away from the login page', () => {
    authState.token = 'tok'
    authState.isAuthenticated = true
    authState.user = { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' }

    renderAt('/login')

    expect(screen.queryByRole('button', { name: /sign in/i })).toBeNull()
  })
})