import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Login } from '../pages/Login'

const loginSpy = vi.fn()

vi.mock('../api/client', () => ({
  API_BASE_URL: 'http://localhost:8000',
  createApiClient: vi.fn(),
  createPublicApiClient: vi.fn(),
  createAuthedApiClient: vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    login: loginSpy,
    logout: vi.fn(),
    fetchUser: vi.fn(),
    token: null,
    user: null,
    isLoading: false,
    isAuthenticated: false,
    isAdmin: false,
  })),
}))

const navigate = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigate,
  }
})

const renderLogin = () =>
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  )

const fillValidCredentials = () => {
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'ValidPass123!' } })
}

describe('Login page', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    loginSpy.mockClear()
    navigate.mockClear()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows validation errors for an invalid password', () => {
    const { container } = renderLogin()

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } })

    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/password must be at least 8 characters/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one uppercase letter/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one digit/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one special character/i)).toBeTruthy()
  })

  it('does not call the API when validation fails', async () => {
    const { createPublicApiClient } = await import('../api/client')
    const { container } = renderLogin()

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } })
    fireEvent.submit(container.querySelector('form')!)

    expect(createPublicApiClient).not.toHaveBeenCalled()
  })

  it('shows the API error when login fails', async () => {
    const { createPublicApiClient } = await import('../api/client')
    vi.mocked(createPublicApiClient).mockReturnValue({
      post: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('Invalid credentials'), {
            status: 401,
            code: 'INVALID_CREDENTIALS',
          }),
        ),
      get: vi.fn(),
      put: vi.fn(),
      del: vi.fn(),
    } as never)

    const { container } = renderLogin()
    fillValidCredentials()
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(screen.getByText(/invalid credentials/i)).toBeTruthy()
    })
  })

  it('stores the token, fetches the profile with that token and navigates to the dashboard', async () => {
    const { createPublicApiClient, createAuthedApiClient } = await import('../api/client')
    const post = vi.fn().mockResolvedValue({
      access_token: 'tok-123',
      token_type: 'bearer',
      expires_in: 900,
    })
    const get = vi.fn().mockResolvedValue({
      id: '1',
      email: 'test@example.com',
      full_name: 'Test User',
      role: 'user',
      created_at: '2026-01-01T00:00:00Z',
    })
    vi.mocked(createPublicApiClient).mockReturnValue({ post, get, put: vi.fn(), del: vi.fn() } as never)
    vi.mocked(createAuthedApiClient).mockReturnValue({ post, get, put: vi.fn(), del: vi.fn() } as never)

    const { container } = renderLogin()
    fillValidCredentials()
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/dashboard')
    })

    // Regression guard: /api/auth/me must be requested with the access token,
    // otherwise the profile request is sent unauthenticated.
    expect(createAuthedApiClient).toHaveBeenCalledWith('tok-123')
    expect(get).toHaveBeenCalledWith('/api/auth/me')
    expect(loginSpy).toHaveBeenCalledWith('tok-123', expect.objectContaining({ id: '1' }))
  })

  it('disables the submit button while the request is in flight', async () => {
    const { createPublicApiClient } = await import('../api/client')
    vi.mocked(createPublicApiClient).mockReturnValue({
      post: vi.fn().mockImplementation(() => new Promise(() => {})),
      get: vi.fn(),
      put: vi.fn(),
      del: vi.fn(),
    } as never)

    const { container } = renderLogin()
    fillValidCredentials()
    fireEvent.submit(container.querySelector('form')!)

    const button = screen.getByRole('button', { name: /signing in/i })
    expect(button).toBeDisabled()
  })
})