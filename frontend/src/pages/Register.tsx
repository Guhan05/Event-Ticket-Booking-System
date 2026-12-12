import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { createPublicApiClient, createAuthedApiClient } from '@/api/client'
import { validatePassword, isValidEmail } from '@/lib/validation'
import type { User } from '@/types'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function Register() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const validate = (): string[] => {
    const messages: string[] = []
    if (!fullName.trim()) messages.push('Full name is required')
    if (!email.trim()) messages.push('Email is required')
    else if (!isValidEmail(email)) messages.push('Email is invalid')
    if (!password) messages.push('Password is required')
    return [...messages, ...validatePassword(password)]
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const validationErrors = validate()
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      setApiError(null)
      return
    }

    setErrors([])
    setApiError(null)
    setIsSubmitting(true)
    try {
      // Registration returns the created user; it does not return a token, so
      // we sign in with the same credentials to obtain one.
      const created = await createPublicApiClient().post<User>('/api/auth/register', {
        email,
        password,
        full_name: fullName,
      })
      const tokens = await createPublicApiClient().post<{ access_token: string }>(
        '/api/auth/login',
        { email, password },
      )
      const profile = await createAuthedApiClient(tokens.access_token).get<User>('/api/auth/me')
      login(tokens.access_token, profile ?? created)
      navigate('/dashboard')
    } catch (err: unknown) {
      const apiErr = err as { message?: string; code?: string }
      setApiError(
        apiErr.code === 'EMAIL_EXISTS'
          ? 'That email is already registered. Try signing in instead.'
          : (apiErr.message || 'Registration failed. Please try again.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600">
              <svg
                className="h-6 w-6 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Create account</h1>
          <p className="mt-1 text-sm text-slate-600">Join EventBooker today</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            id="full_name"
            label="Full name"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            id="email"
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <p className="text-xs text-slate-500">
            At least 8 characters with an uppercase letter, a lowercase letter, a number and a
            special character.
          </p>

          {errors.length > 0 && (
            <ul className="space-y-1 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}

          {apiError && (
            <p
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              role="alert"
            >
              {apiError}
            </p>
          )}

          <Button type="submit" className="w-full" loading={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}