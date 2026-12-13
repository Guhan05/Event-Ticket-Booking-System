import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Login } from '@/pages/Login'
import { Register } from '@/pages/Register'
import { Dashboard } from '@/pages/Dashboard'
import { EventDetails } from '@/pages/EventDetails'
import { Bookings } from '@/pages/Bookings'
import { ChangePassword } from '@/pages/ChangePassword'
import { Admin } from '@/pages/Admin'
import { NotFound } from '@/pages/NotFound'
import { Navbar } from '@/components/Navbar'
import { Spinner } from '@/components/ui/Spinner'

function FullPageSpinner({ label }: { label: string }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50"
      role="status"
      aria-live="polite"
    >
      <Spinner size="lg" className="text-indigo-600" />
      <p className="text-sm text-slate-600">{label}</p>
    </div>
  )
}

/**
 * Gate for authenticated routes.
 *
 * While the stored token is being validated the page is *not* rendered, so
 * protected components never mount for a visitor without a valid session.
 */
function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <FullPageSpinner label="Checking your session..." />
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <>{children}</>
}

/** Gate for admin-only routes (requires a valid session AND the admin role). */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth()

  if (isLoading) {
    return <FullPageSpinner label="Checking your session..." />
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />
  }
  return <>{children}</>
}

/** Auth pages redirect to the dashboard when a session already exists. */
function PublicOnly({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return <FullPageSpinner label="Loading..." />
  }
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }
  return <>{children}</>
}

function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1">{children}</main>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <Login />
            </PublicOnly>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnly>
              <Register />
            </PublicOnly>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <AppLayout>
                <Dashboard />
              </AppLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/events/:eventId"
          element={
            <RequireAuth>
              <AppLayout>
                <EventDetails />
              </AppLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/bookings"
          element={
            <RequireAuth>
              <AppLayout>
                <Bookings />
              </AppLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/change-password"
          element={
            <RequireAuth>
              <AppLayout>
                <ChangePassword />
              </AppLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AppLayout>
                <Admin />
              </AppLayout>
            </RequireAdmin>
          }
        />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App