import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Login } from '../pages/Login'

vi.mock('../api/client', () => ({
  createApiClient: vi.fn(() => ({
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
  })),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    login: vi.fn(),
    token: null,
    user: null,
    isLoading: false,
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

describe('Login page', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
    navigate.mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows validation errors for invalid password', () => {
    const { container } = render(<Login />)

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } })

    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/password must be at least 8 characters/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one uppercase letter/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one digit/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one special character/i)).toBeTruthy()
  })

  it('shows error for too short password', () => {
    const { container } = render(<Login />)

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'Short1!' } })

    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/password must be at least 8 characters/i)).toBeTruthy()
  })

  it('shows API error when login fails', async () => {
    const { createApiClient } = await import('../api/client')
    vi.mocked(createApiClient).mockReturnValue({
      post: vi.fn().mockRejectedValue(Object.assign(new Error('Invalid credentials'), { status: 400, code: 'INVALID_CREDENTIALS' })),
      get: vi.fn(),
      put: vi.fn(),
      del: vi.fn(),
    })

    const { container } = render(<Login />)

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'ValidPass123!' } })

    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(screen.getByText(/invalid credentials/i)).toBeTruthy()
    })
  })

  it('navigates to /dashboard on successful login', async () => {
    const { createApiClient } = await import('../api/client')
    vi.mocked(createApiClient).mockReturnValue({
      post: vi.fn().mockResolvedValue({
        access_token: 'tok-123',
        token_type: 'bearer',
        expires_in: 900,
      }),
      get: vi.fn().mockResolvedValue({
        id: '1',
        email: 'test@example.com',
        full_name: 'Test User',
        role: 'user',
        created_at: '2026-01-01T00:00:00Z',
      }),
      put: vi.fn(),
      del: vi.fn(),
    })

    const { container } = render(<Login />)

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'ValidPass123!' } })

    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/dashboard')
    })
  })
})