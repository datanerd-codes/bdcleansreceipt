import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LoadingState from './components/common/LoadingState'
import AppLayout from './components/layout/AppLayout'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { CompanyProvider } from './contexts/CompanyContext'
import { ToastProvider } from './contexts/ToastContext'
import AcceptInvite from './pages/AcceptInvite'
import Clients from './pages/Clients'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Payments from './pages/Payments'
import Properties from './pages/Properties'
import PublicReceipt from './pages/PublicReceipt'
import Receipts from './pages/Receipts'
import Reports from './pages/Reports'
import ResetPassword from './pages/ResetPassword'
import Settings from './pages/Settings'
import Staff from './pages/Staff'
import Transactions from './pages/Transactions'

function ProtectedRoute({ children, allow = true }) {
  const { user, isActive, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState label="Verifying BrillaAgency session..." />
      </div>
    )
  }
  if (!user || !isActive) {
    return <Navigate to="/login" replace />
  }
  if (!allow) {
    return <Navigate to="/dashboard" replace />
  }
  return children
}

function AppRoutes() {
  const { user, isActive, isOwner, canViewReports, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState label="Initialising BrillaAgency..." />
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user && isActive ? <Navigate to="/dashboard" replace /> : <Login />}
      />
      <Route path="/accept-invite" element={<AcceptInvite />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/r/:token" element={<PublicReceipt />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="receipts" element={<Receipts />} />
        <Route path="payments" element={<Payments />} />
        <Route path="clients" element={<Clients />} />
        <Route path="properties" element={<Properties />} />
        <Route
          path="staff"
          element={
            <ProtectedRoute allow={isOwner}>
              <Staff />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute allow={canViewReports}>
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute allow={isOwner}>
              <Settings />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to={user && isActive ? '/dashboard' : '/login'} replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CompanyProvider>
            <AppRoutes />
          </CompanyProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
