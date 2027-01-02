import React from 'react'
import { Routes, Route, Outlet } from 'react-router-dom'
import HomePage from './pages/home/HomePage'
import ProjectsPage from './pages/projects/ProjectsPage'
import CompaniesPage from './pages/companies/CompaniesPage'
import CompanyDetailsPage from './pages/companies/CompanyDetailsPage'
import CalendarPage from './pages/calendar/CalendarPage'
import ReportsPage from './pages/reports/ReportsPage'
import ReportDetailsPage from './pages/reports/ReportDetailsPage'
import SavedReportPage from './pages/reports/SavedReportPage'
import TaskPage from './pages/tasks/TaskPage'
import FilesPage from './pages/files/FilesPage'
import ProjectDetailsPage from './pages/projects/ProjectDetailsPage'
import ProjectFilesPage from './pages/projects/ProjectFilesPage'
import ProjectKanbanPage from './pages/projects/ProjectKanbanPage'
import ProjectCalendarPage from './pages/projects/ProjectCalendarPage'
import ProjectSprintsPage from './pages/projects/ProjectSprintsPage'
import ManagerHomePage from './pages/home/ManagerHomePage'
import LoginPage from './pages/auth/LoginPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import RegisterInvitationPage from './pages/auth/RegisterInvitationPage'
import AdminPanelPage from './pages/admin/AdminPanelPage'
import SettingsPage from './pages/settings/SettingsPage'
import RequireAuth from './components/auth/RequireAuth'
import RequireManagerAccess, { RequireAdminAccess } from './components/auth/RequireManagerAccess'
import NotFoundPage from './pages/errors/NotFoundPage'
import ForbiddenPage from './pages/errors/ForbiddenPage'

const App: React.FC = () => {
  return (
    <>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      <Route path="/rejestracja/:invitationId" element={<RegisterInvitationPage />} />
      <Route path="/auth/invite" element={<RegisterInvitationPage />} />

      <Route
        element={
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/homepage-manager" element={<ManagerHomePage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
        <Route path="/projects/:projectId/tablica-kanban" element={<ProjectKanbanPage />} />
        <Route path="/projects/:projectId/kalendarz" element={<ProjectCalendarPage />} />
        <Route path="/projects/:projectId/sprinty" element={<ProjectSprintsPage />} />
        <Route path="/projects/:projectId/repozytorium-plikow" element={<ProjectFilesPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route element={<RequireManagerAccess />}>
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/companies/:companyId" element={<CompanyDetailsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/reports/saved/:reportId" element={<SavedReportPage />} />
          <Route path="/reports/:reportType" element={<ReportDetailsPage />} />
        </Route>
        <Route path="/task/:assignmentId" element={<TaskPage />} />
        <Route path="/files" element={<FilesPage />} />
        <Route element={<RequireAdminAccess />}>
          <Route path="/panel-administratora" element={<AdminPanelPage />} />
        </Route>
        <Route path="/ustawienia" element={<SettingsPage />} />
        <Route path="/403" element={<ForbiddenPage />} />
        {/* Każdy inny adres. Wewnątrz RequireAuth: niezalogowany trafi najpierw na logowanie. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    {/* <ReactQueryDevtools initialIsOpen={true} /> */}
    </>
  )
}

export default App
