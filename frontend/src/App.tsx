import { Link, Route, Routes } from 'react-router-dom'
import { AppLayout, RequireRole } from './components/AppLayout'
import { buttonClass, EmptyState } from './components/ui'
import { AdminUsersPage, AuditPage } from './pages/AdminPages'
import { LoginPage, RegisterPage } from './pages/AuthPages'
import { CareerPage } from './pages/CareerPage'
import { CareersPage } from './pages/CareersPage'
import { CatalogPage } from './pages/CatalogPage'
import { DashboardPage } from './pages/DashboardPage'
import { JobsPage } from './pages/JobsPage'
import { LandingPage } from './pages/LandingPage'
import { ModelPage } from './pages/ModelPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PlanPage } from './pages/PlanPage'
import { SettingsPage } from './pages/SettingsPage'
import { SkillsPage } from './pages/SkillsPage'

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="careers" element={<CareersPage />} />
        <Route path="careers/:id" element={<CareerPage />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="model" element={<ModelPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route element={<RequireRole roles={['admin']} />}>
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <EmptyState
            title="Page not found"
            action={
              <Link to="/" className={buttonClass()}>
                Go to the start page
              </Link>
            }
          >
            The address may be wrong or the page was moved.
          </EmptyState>
        }
      />
    </Routes>
  )
}
