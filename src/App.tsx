import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ProtectedRoute } from './components/ProtectedRoute';

const AlertsPage = lazy(() =>
  import('./pages/AlertsPage').then((m) => ({ default: m.AlertsPage }))
);
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const MyPostsPage = lazy(() =>
  import('./pages/MyPostsPage').then((m) => ({ default: m.MyPostsPage }))
);
const PostDetailPage = lazy(() =>
  import('./pages/PostDetailPage').then((m) => ({ default: m.PostDetailPage }))
);
const ReportLostPage = lazy(() =>
  import('./pages/ReportLostPage').then((m) => ({ default: m.ReportLostPage }))
);

const AdminCatalogPage = lazy(() =>
  import('./pages/admin/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminLostPage = lazy(() =>
  import('./pages/admin/AdminItemsPages').then((m) => ({ default: m.AdminLostPage }))
);
const AdminFoundPage = lazy(() =>
  import('./pages/admin/AdminItemsPages').then((m) => ({ default: m.AdminFoundPage }))
);
const AdminMatchesPage = lazy(() =>
  import('./pages/admin/AdminItemsPages').then((m) => ({ default: m.AdminMatchesPage }))
);
const AdminReturnedPage = lazy(() =>
  import('./pages/admin/AdminItemsPages').then((m) => ({ default: m.AdminReturnedPage }))
);
const AdminLogExportPage = lazy(() =>
  import('./pages/admin/AdminLogExportPage').then((m) => ({ default: m.AdminLogExportPage }))
);
const AdminPeoplePage = lazy(() =>
  import('./pages/admin/AdminPeoplePage').then((m) => ({ default: m.AdminPeoplePage }))
);
const AdminRolesPage = lazy(() =>
  import('./pages/admin/AdminRolesPage').then((m) => ({ default: m.AdminRolesPage }))
);

const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const MfaPage = lazy(() =>
  import('./pages/auth/MfaPage').then((m) => ({ default: m.MfaPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const VerifyPage = lazy(() =>
  import('./pages/auth/VerifyPage').then((m) => ({ default: m.VerifyPage }))
);

const StaffHomePage = lazy(() =>
  import('./pages/staff/StaffHomePage').then((m) => ({ default: m.StaffHomePage }))
);
const StaffIntakePage = lazy(() =>
  import('./pages/staff/StaffIntakePage').then((m) => ({ default: m.StaffIntakePage }))
);
const StaffMatchesPage = lazy(() =>
  import('./pages/staff/StaffMatchesPage').then((m) => ({ default: m.StaffMatchesPage }))
);
const StaffReturnPage = lazy(() =>
  import('./pages/staff/StaffReturnPage').then((m) => ({ default: m.StaffReturnPage }))
);

function PageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="clay-card flex items-center gap-2.5 px-6 py-4 text-sm font-medium text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-[#5a87b4]" />
        <span>Loading...</span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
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
    </Suspense>
  );
}
