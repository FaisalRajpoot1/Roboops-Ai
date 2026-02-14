import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import MainLayout from '@/components/layout/MainLayout'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { ToastContainer } from '@/components/common/Toast'

// Lazy load pages for code splitting
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Tasks = lazy(() => import('@/pages/Tasks'))
const Analytics = lazy(() => import('@/pages/Analytics'))
const AICopilot = lazy(() => import('@/pages/AICopilot'))
const Alerts = lazy(() => import('@/pages/Alerts'))
const Logs = lazy(() => import('@/pages/Logs'))
const Settings = lazy(() => import('@/pages/Settings'))
const RobotDetail = lazy(() => import('@/pages/RobotDetail'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="text-center space-y-4">
        <LoadingSpinner size="lg" />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    </div>
  )
}

function AuthPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <LoadingSpinner size="lg" />
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <Routes>
        {/* Public routes - outside MainLayout */}
        <Route path="/login" element={
          <Suspense fallback={<AuthPageLoader />}>
            <Login />
          </Suspense>
        } />
        <Route path="/register" element={
          <Suspense fallback={<AuthPageLoader />}>
            <Register />
          </Suspense>
        } />
        <Route path="/forgot-password" element={
          <Suspense fallback={<AuthPageLoader />}>
            <ForgotPassword />
          </Suspense>
        } />

        {/* Protected routes - inside MainLayout */}
        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={
              <Suspense fallback={<PageLoader />}>
                <Dashboard />
              </Suspense>
            } />
            <Route path="/tasks" element={
              <Suspense fallback={<PageLoader />}>
                <Tasks />
              </Suspense>
            } />
            <Route path="/analytics" element={
              <Suspense fallback={<PageLoader />}>
                <Analytics />
              </Suspense>
            } />
            <Route path="/ai-copilot" element={
              <Suspense fallback={<PageLoader />}>
                <AICopilot />
              </Suspense>
            } />
            <Route path="/alerts" element={
              <Suspense fallback={<PageLoader />}>
                <Alerts />
              </Suspense>
            } />
            <Route path="/logs" element={
              <Suspense fallback={<PageLoader />}>
                <Logs />
              </Suspense>
            } />
            <Route path="/settings" element={
              <Suspense fallback={<PageLoader />}>
                <Settings />
              </Suspense>
            } />
            <Route path="/robots/:id" element={
              <Suspense fallback={<PageLoader />}>
                <RobotDetail />
              </Suspense>
            } />
          </Route>
        </Route>
      </Routes>
      <ToastContainer />
    </ErrorBoundary>
  )
}

export default App
