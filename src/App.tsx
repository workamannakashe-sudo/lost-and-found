import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AlertsPage } from './pages/AlertsPage';
import { HomePage } from './pages/HomePage';
import { MyPostsPage } from './pages/MyPostsPage';
import { PostDetailPage } from './pages/PostDetailPage';
import { ReportLostPage } from './pages/ReportLostPage';
import { AdminCatalogPage } from './pages/admin/AdminCatalogPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import {
  AdminFoundPage,
  AdminLostPage,
  AdminMatchesPage,
  AdminReturnedPage,
} from './pages/admin/AdminItemsPages';
import { AdminLogExportPage } from './pages/admin/AdminLogExportPage';
import { AdminPeoplePage } from './pages/admin/AdminPeoplePage';
import { AdminRolesPage } from './pages/admin/AdminRolesPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { MfaPage } from './pages/auth/MfaPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyPage } from './pages/auth/VerifyPage';
import { StaffHomePage } from './pages/staff/StaffHomePage';
import { StaffIntakePage } from './pages/staff/StaffIntakePage';
import { StaffMatchesPage } from './pages/staff/StaffMatchesPage';
import { StaffReturnPage } from './pages/staff/StaffReturnPage';

export default function App() {
  return (
    <Routes>
      {/* Public / Auth routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route path="/forgot" element={<ForgotPasswordPage />} />
      <Route path="/reset" element={<ResetPasswordPage />} />
      <Route path="/mfa" element={<MfaPage />} />

      {/* Student+ routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute minRank={1}>
            <HomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/post/:id"
        element={
          <ProtectedRoute minRank={1}>
            <PostDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/lost/new"
        element={
          <ProtectedRoute minRank={1}>
            <ReportLostPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/me"
        element={
          <ProtectedRoute minRank={1}>
            <MyPostsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/alerts"
        element={
          <ProtectedRoute minRank={1}>
            <AlertsPage />
          </ProtectedRoute>
        }
      />

      {/* Staff+ routes */}
      <Route
        path="/staff"
        element={
          <ProtectedRoute minRank={2}>
            <StaffHomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/intake"
        element={
          <ProtectedRoute minRank={2}>
            <StaffIntakePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/matches"
        element={
          <ProtectedRoute minRank={2}>
            <StaffMatchesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/return/:id"
        element={
          <ProtectedRoute minRank={2}>
            <StaffReturnPage />
          </ProtectedRoute>
        }
      />

      {/* Admin+ routes (require aal2 MFA) */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute minRank={3}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/lost"
        element={
          <ProtectedRoute minRank={3}>
            <AdminLostPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/found"
        element={
          <ProtectedRoute minRank={3}>
            <AdminFoundPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/returned"
        element={
          <ProtectedRoute minRank={3}>
            <AdminReturnedPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/matches"
        element={
          <ProtectedRoute minRank={3}>
            <AdminMatchesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/people"
        element={
          <ProtectedRoute minRank={3}>
            <AdminPeoplePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/admins"
        element={
          <ProtectedRoute minRank={4}>
            <AdminRolesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/catalog"
        element={
          <ProtectedRoute minRank={3}>
            <AdminCatalogPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/log"
        element={
          <ProtectedRoute minRank={3}>
            <AdminLogExportPage />
          </ProtectedRoute>
        }
      />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
