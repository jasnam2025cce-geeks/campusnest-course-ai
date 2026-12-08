import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ErrorBoundary from './components/common/ErrorBoundary';
import ProtectedRoute from './components/common/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AssignmentsListPage from './pages/AssignmentsListPage';
import CreateAssignmentPage from './pages/CreateAssignmentPage';
import AssignmentDetailPage from './pages/AssignmentDetailPage';
import AnalyticsPage from './pages/AnalyticsPage';
import WorkspaceSettingsPage from './pages/WorkspaceSettingsPage';
import AdminMembersPage from './pages/AdminMembersPage';
import AdminAuditLogsPage from './pages/AdminAuditLogsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/assignments"
              element={
                <ProtectedRoute>
                  <AssignmentsListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assignments/new"
              element={
                <ProtectedRoute>
                  <CreateAssignmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assignments/:id"
              element={
                <ProtectedRoute>
                  <AssignmentDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <WorkspaceSettingsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin/members"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminMembersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminAuditLogsPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/assignments" replace />} />
          </Routes>
        </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}