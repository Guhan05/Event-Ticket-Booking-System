import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { createApiClient } from '../api/client'
import type { User } from '../context/AuthContext'

export function Register() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [apiError, setApiError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const api = createApiClient(import.meta.env.VITE_API_URL ?? 'http://localhost:8000', '')

  const validate = (): string[] => {
    const errors: string[] = []
    if (!email) errors.push('Email is required')
    if (!password) errors.push('Password is required')
    if (!fullName) errors.push('Full name is required')
    if (!email || !password || !fullName) return errors
    if (password.length < 8) errors.push('Password must be at least 8 characters')
    if (!/[A-Z]/.test(password)) errors.push('Password must contain at least one uppercase letter')
    if (!/[a-z]/.test(password)) errors.push('Password must contain at least one lowercase letter')
    if (!/[0-9]/.test(password)) errors.push('Password must contain at least one digit')
    if (!/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) {
      errors.push('Password must contain at least one special character')
    }
    return errors
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const validationErrors = validate()
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      setApiError(null)
      return
    }

    setIsLoading(true)
    setErrors([])
    setApiError(null)
    try {
      const data = await api.post<{ id: string; email: string; full_name: string; role: string; created_at: string; access_token?: string }>('/api/auth/register', {
        email,
        password,
        full_name: fullName,
      })
      login(data.access_token ?? '', data as User)
      navigate('/dashboard')
    } catch (err: unknown) {
      const apiErr = err as { message?: string; code?: string; status?: number }
      setApiError(apiErr.message || 'Registration failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="login-page">
      <h1>Register</h1>
      {errors.length > 0 && (
        <div className="errors">
          {errors.map((err, i) => (
            <div key={i} className="error">{err}</div>
          ))}
        </div>
      )}
      {apiError && <div className="error">{apiError}</div>}
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="full_name">Full name</label>
          <input id="full_name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Creating account...' : 'Create account'}
        </button>
      </form>
      <p>Already have an account? <a href="/login">Sign in</a></p>
    </div>
  )
}