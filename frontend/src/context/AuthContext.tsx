import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from 'react'
import { createApiClient, API_BASE_URL, createAuthedApiClient } from '@/api/client'
import type { User } from '@/types'

export interface AuthContextType {
  token: string | undefined
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (token: string, user: User) => void
  logout: () => void
  fetchUser: () => Promise<void>
  api: ReturnType<typeof createApiClient>
}

const AuthContext = createContext<AuthContextType | null>(null)

const TOKEN_KEY = 'token'
const USER_KEY = 'user'

function readStoredToken(): string | undefined {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || undefined
  } catch {
    return undefined
  }
}

function readStoredUser(): User | null {
  try {
    const raw = sessionStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | undefined>(readStoredToken)
  const [user, setUser] = useState<User | null>(readStoredUser)
  const [isLoading, setIsLoading] = useState(true)

  // The client is memoised so that identity only changes when the token
  // changes. A fresh object on every render would re-trigger every data
  // effect in the app.
  const api = useMemo(
    () => (token ? createAuthedApiClient(token) : createApiClient(API_BASE_URL)),
    [token],
  )

  const login = useCallback((newToken: string, newUser: User) => {
    sessionStorage.setItem(TOKEN_KEY, newToken)
    sessionStorage.setItem(USER_KEY, JSON.stringify(newUser))
    setToken(newToken)
    setUser(newUser)
    setIsLoading(false)
  }, [])

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(USER_KEY)
    setToken(undefined)
    setUser(null)
  }, [])

  const logout = useCallback(() => {
    clearSession()
  }, [clearSession])

  const fetchUser = useCallback(async () => {
    if (!token) {
      setIsLoading(false)
      return
    }
    try {
      const data = await api.get<User>('/api/auth/me')
      setUser(data)
      sessionStorage.setItem(USER_KEY, JSON.stringify(data))
    } catch {
      // An invalid/expired token is equivalent to being logged out.
      clearSession()
    } finally {
      setIsLoading(false)
    }
  }, [token, api, clearSession])

  useEffect(() => {
    void fetchUser()
  }, [fetchUser])

  useEffect(() => {
    // Keep multiple tabs in sync when one of them logs out.
    const handleStorage = (e: StorageEvent) => {
      if (e.key === TOKEN_KEY && !e.newValue) {
        clearSession()
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [clearSession])

  const value = useMemo<AuthContextType>(
    () => ({
      token,
      user,
      isLoading,
      isAuthenticated: Boolean(token),
      isAdmin: user?.role === 'admin',
      login,
      logout,
      fetchUser,
      api,
    }),
    [token, user, isLoading, login, logout, fetchUser, api],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}