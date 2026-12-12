import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Register } from '../pages/Register'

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
  return { ...actual, useNavigate: () => navigate }
})

const renderRegister = () =>
  render(
    <MemoryRouter>
      <Register />
    </MemoryRouter>,
  )

const fillValidForm = () => {
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Test User' } })
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'ValidPass123!' } })
}

describe('Register page', () => {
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
    const { container } = renderRegister()

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } })
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Test User' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } })

    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/password must be at least 8 characters/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one uppercase letter/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one digit/i)).toBeTruthy()
    expect(screen.getByText(/password must contain at least one special character/i)).toBeTruthy()
  })

  it('requires a full name', () => {
    const { container } = renderRegister()
    fireEvent.submit(container.querySelector('form')!)
    expect(screen.getByText(/full name is required/i)).toBeTruthy()
  })

  it('shows a friendly error when the email is already registered', async () => {
    const { createPublicApiClient } = await import('../api/client')
    vi.mocked(createPublicApiClient).mockReturnValue({
      post: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('Email already registered'), { status: 409, code: 'EMAIL_EXISTS' }),
        ),
      get: vi.fn(),
      put: vi.fn(),
      del: vi.fn(),
    } as never)

    const { container } = renderRegister()
    fillValidForm()
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(screen.getByText(/already registered/i)).toBeTruthy()
    })
  })

  it('signs in after registering and navigates to the dashboard', async () => {
    const { createPublicApiClient, createAuthedApiClient } = await import('../api/client')
    const created = {
      id: '1',
      email: 'test@example.com',
      full_name: 'Test User',
      role: 'user',
      created_at: '2026-01-01T00:00:00Z',
    }
    const post = vi
      .fn()
      .mockImplementationOnce(() => Promise.resolve(created))
      .mockImplementationOnce(() =>
        Promise.resolve({ access_token: 'tok-1', token_type: 'bearer', expires_in: 900 }),
      )
    const get = vi.fn().mockResolvedValue(created)
    vi.mocked(createPublicApiClient).mockReturnValue({ post, get, put: vi.fn(), del: vi.fn() } as never)
    vi.mocked(createAuthedApiClient).mockReturnValue({ post, get, put: vi.fn(), del: vi.fn() } as never)

    const { container } = renderRegister()
    fillValidForm()
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/dashboard')
    })

    // The API does not return a token on registration, so the client signs in.
    expect(post).toHaveBeenCalledWith('/api/auth/register', {
      email: 'test@example.com',
      password: 'ValidPass123!',
      full_name: 'Test User',
    })
    expect(post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'test@example.com',
      password: 'ValidPass123!',
    })
    expect(createAuthedApiClient).toHaveBeenCalledWith('tok-1')
    expect(loginSpy).toHaveBeenCalledWith('tok-1', expect.objectContaining({ id: '1' }))
  })
})