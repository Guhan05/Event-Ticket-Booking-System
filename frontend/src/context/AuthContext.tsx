import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { createApiClient } from '@/api/client'
import { APIError } from '@/lib/errors'

export interface User {
  id: string
  email: string
  full_name: string
  role: 'user' | 'admin'
  created_at: string
}

export interface AuthContextType {
  token: string | undefined
  user: User | null
  isLoading: boolean
  login: (token: string, user: User) => void
  logout: () => void
  fetchUser: () => Promise<void>
  api: ReturnType<typeof createApiClient>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | undefined>(() => {
    return sessionStorage.getItem('token') || undefined
  })
  const [user, setUser] = useState<User | null>(() => {
    const raw = sessionStorage.getItem('user')
    return raw ? JSON.parse(raw) : null
  })
  const [isLoading, setIsLoading] = useState(true)

  const api = createApiClient(import.meta.env.VITE_API_URL ?? 'http://localhost:8000', token)

  const login = useCallback((newToken: string, newUser: User) => {
    setToken(newToken)
    setUser(newUser)
    sessionStorage.setItem('token', newToken)
    sessionStorage.setItem('user', JSON.stringify(newUser))
  }, [])

  const logout = useCallback(() => {
    setToken(undefined)
    setUser(null)
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    window.location.href = '/login'
  }, [])

  const fetchUser = useCallback(async () => {
    if (!token) {
      setIsLoading(false)
      return
    }
    try {
      const data = await api.get<User>('/api/auth/me')
      setUser(data)
      sessionStorage.setItem('user', JSON.stringify(data))
    } catch (err: unknown) {
      if ((err as APIError).status === 401) {
        logout()
      }
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [token, api, logout])

  useEffect(() => {
    fetchUser()
  }, [fetchUser])

  useEffect(() => {
    // Listen for storage changes (e.g., logout in another tab)
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'token' && !e.newValue) {
        logout()
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [logout])

  return (
    <AuthContext.Provider value={{ token, user, isLoading, login, logout, fetchUser, api }}>
      {children}
    </AuthContext.Provider>
  )
}