import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { ApiError } from './api/client'
import { AuthProvider } from './auth/AuthContext'
import { AuthLayout } from './components/AuthLayout'
import { RequireRole } from './auth/RequireRole'
import { PanelLayout } from './components/PanelLayout'
import { SiteLayout } from './components/SiteLayout'
import 'leaflet/dist/leaflet.css'
import './index.css'
import { AccountPage } from './pages/Account'
import { AdminReportPage } from './pages/admin/AdminReport'
import { AdminDashboard } from './pages/admin/Dashboard'
import { AdminMapPage } from './pages/admin/Map'
import { AdminReportsPage } from './pages/admin/Reports'
import { AdminWorkersPage } from './pages/admin/Workers'
import { HomePage } from './pages/Home'
import { LandingPage } from './pages/Landing'
import { LoginPage } from './pages/Login'
import { MyReportsPage } from './pages/MyReports'
import { NewReportPage } from './pages/NewReport'
import { NotFoundPage } from './pages/Placeholders'
import { RegisterPage } from './pages/Register'
import { ReportDetailPage } from './pages/ReportDetail'
import { WorkerJobsPage } from './pages/worker/Jobs'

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
            {/* Login and sign-up: their own page, without the site navigation */}
            <Route element={<AuthLayout />}>
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
            </Route>

            {/* Public site: landing page, then the feed residents use */}
            <Route element={<SiteLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="feed" element={<HomePage />} />
              <Route path="reports/:id" element={<ReportDetailPage />} />
              <Route element={<RequireRole roles={['resident']} />}>
                <Route path="my" element={<MyReportsPage />} />
                <Route path="reports/new" element={<NewReportPage />} />
                <Route path="account" element={<AccountPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Admin panel */}
            <Route element={<RequireRole roles={['admin']} />}>
              <Route path="admin" element={<PanelLayout panel="admin" />}>
                <Route index element={<AdminDashboard />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="reports/:id" element={<AdminReportPage />} />
                <Route path="map" element={<AdminMapPage />} />
                <Route path="workers" element={<AdminWorkersPage />} />
                <Route path="account" element={<AccountPage />} />
              </Route>
            </Route>

            {/* Field worker panel */}
            <Route element={<RequireRole roles={['worker']} />}>
              <Route path="worker" element={<PanelLayout panel="worker" />}>
                <Route index element={<WorkerJobsPage />} />
                <Route path="done" element={<WorkerJobsPage done />} />
                <Route path="account" element={<AccountPage />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
