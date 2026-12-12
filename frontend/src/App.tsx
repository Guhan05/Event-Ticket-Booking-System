import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { Dashboard } from './pages/Dashboard'
import { Bookings } from './pages/Bookings'
import { Admin } from './pages/Admin'

function requireAuth() {
  const { token, isLoading } = useAuth()
  if (isLoading) return <Navigate to="/login" />
  if (!token) return <Navigate to="/login" />
  return null
}

function requireAdmin() {
  const { user, isLoading } = useAuth()
  if (isLoading) return <Navigate to="/login" />
  if (!user || user.role !== 'admin') return <Navigate to="/dashboard" />
  return null
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/dashboard"
          element={
            <>
              {requireAuth()}
              <Dashboard />
            </>
          }
        />
        <Route
          path="/bookings"
          element={
            <>
              {requireAuth()}
              <Bookings />
            </>
          }
        />
        <Route
          path="/admin"
          element={
            <>
              {requireAuth()}
              {requireAdmin()}
              <Admin />
            </>
          }
        />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App