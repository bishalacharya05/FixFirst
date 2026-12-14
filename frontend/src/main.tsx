import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { ApiError } from './api/client'
import { AuthProvider } from './auth/AuthContext'
import { RequireRole } from './auth/RequireRole'
import { Layout } from './components/Layout'
import './index.css'
import { AdminDashboard } from './pages/admin/Dashboard'
import { HomePage } from './pages/Home'
import { LoginPage } from './pages/Login'
import { MyReportsPage, NotFoundPage, WorkerJobsPage } from './pages/Placeholders'
import { RegisterPage } from './pages/Register'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry 4xx errors (e.g. 403); do retry network blips once.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route element={<RequireRole roles={['resident']} />}>
                <Route path="my" element={<MyReportsPage />} />
              </Route>
              <Route element={<RequireRole roles={['admin']} />}>
                <Route path="admin" element={<AdminDashboard />} />
              </Route>
              <Route element={<RequireRole roles={['worker']} />}>
                <Route path="worker" element={<WorkerJobsPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
