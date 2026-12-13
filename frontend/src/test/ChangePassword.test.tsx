import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChangePassword } from '@/pages/ChangePassword'

// A single stable api object: a fresh object per render would make the memoised
// client inside AuthContext change identity every render and re-trigger effects.
const { apiStub } = vi.hoisted(() => ({
  apiStub: { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    api: apiStub,
    user: { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' },
    token: 'tok',
    isAuthenticated: true,
    isAdmin: false,
  }),
}))

const renderPage = () =>
  render(
    <MemoryRouter>
      <ChangePassword />
    </MemoryRouter>,
  )

const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

const VALID = {
  current: 'OldPass123!',
  next: 'NewPass456!',
}

describe('ChangePassword page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiStub.post.mockResolvedValue({ id: '1', email: 'u@e.com', full_name: 'User', role: 'user' })
  })

  it('renders the three password fields and the submit button', () => {
    renderPage()

    expect(screen.getByLabelText(/current password/i)).toBeTruthy()
    expect(screen.getByLabelText(/^new password/i)).toBeTruthy()
    expect(screen.getByLabelText(/confirm new password/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /change password/i })).toBeTruthy()
  })

  it('does not call the API when a field is empty', () => {
    const { container } = renderPage()
    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/current password is required/i)).toBeTruthy()
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('rejects a weak new password', () => {
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, 'weak')
    fill(/confirm new password/i, 'weak')
    fireEvent.submit(container.querySelector('form')!)

    // The error list (role=list) carries the policy messages
    expect(screen.getByRole('list').textContent).toMatch(/at least 8 characters/i)
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('rejects a new password that does not match the confirmation', () => {
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, VALID.next)
    fill(/confirm new password/i, 'DifferentPass1!')
    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/passwords do not match/i)).toBeTruthy()
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('rejects a new password identical to the current one', () => {
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, VALID.current)
    fill(/confirm new password/i, VALID.current)
    fireEvent.submit(container.querySelector('form')!)

    expect(screen.getByText(/must be different/i)).toBeTruthy()
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('submits both passwords to the API and confirms success', async () => {
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, VALID.next)
    fill(/confirm new password/i, VALID.next)
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(apiStub.post).toHaveBeenCalledWith('/api/auth/change-password', {
        current_password: VALID.current,
        new_password: VALID.next,
      })
    })
    await waitFor(() => {
      expect(screen.getByText(/password changed/i)).toBeTruthy()
    })
    // The form is cleared after a successful change
    expect((screen.getByLabelText(/current password/i) as HTMLInputElement).value).toBe('')
  })

  it('shows the backend error when the current password is wrong', async () => {
    apiStub.post.mockRejectedValue(
      Object.assign(new Error('Invalid credentials'), { status: 401, code: 'INVALID_CREDENTIALS' }),
    )
    const { container } = renderPage()
    fill(/current password/i, 'WrongPass1!')
    fill(/^new password/i, VALID.next)
    fill(/confirm new password/i, VALID.next)
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/invalid credentials/i)
    })
  })

  it('keeps the submitted values so the user can retry after an error', async () => {
    apiStub.post.mockRejectedValue(Object.assign(new Error('nope'), { status: 500 }))
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, VALID.next)
    fill(/confirm new password/i, VALID.next)
    fireEvent.submit(container.querySelector('form')!)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy()
    })
    expect((screen.getByLabelText(/^new password/i) as HTMLInputElement).value).toBe(VALID.next)
  })

  it('disables the submit button while the request is in flight', async () => {
    let resolve: (v: unknown) => void = () => {}
    apiStub.post.mockImplementation(() => new Promise((r) => (resolve = r)))
    const { container } = renderPage()
    fill(/current password/i, VALID.current)
    fill(/^new password/i, VALID.next)
    fill(/confirm new password/i, VALID.next)
    fireEvent.submit(container.querySelector('form')!)

    const button = screen.getByRole('button', { name: /changing/i })
    expect(button).toBeDisabled()

    resolve({ id: '1' })
    await waitFor(() => expect(screen.getByText(/password changed/i)).toBeTruthy())
  })
})