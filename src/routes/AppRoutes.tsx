import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../domains/auth/AuthContext';
import ProtectedRoute from './ProtectedRoute';
import RoleGuard from './RoleGuard';

const LoginPage = lazy(() => import('../pages/LoginPage').then(({ LoginPage }) => ({ default: LoginPage })));
const SetupPasswordPage = lazy(() => import('../pages/SetupPasswordPage').then(({ SetupPasswordPage }) => ({ default: SetupPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage').then(({ ResetPasswordPage }) => ({ default: ResetPasswordPage })));
const UsersPage = lazy(() => import('../pages/UsersPage').then(({ UsersPage }) => ({ default: UsersPage })));
const ActivityPage = lazy(() => import('../pages/ActivityPage').then(({ ActivityPage }) => ({ default: ActivityPage })));
const ClientsPage = lazy(() => import('../pages/ClientsPage').then(({ ClientsPage }) => ({ default: ClientsPage })));
const DevicesPage = lazy(() => import('../pages/DevicesPage').then(({ DevicesPage }) => ({ default: DevicesPage })));
const HardeningPage = lazy(() => import('../pages/HardeningPage').then(({ HardeningPage }) => ({ default: HardeningPage })));

const ADMIN_ROLES = ['ADMIN', 'SUPERADMINISTRADOR'];

class PageErrorBoundary extends React.Component<React.PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Error al cargar la página:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="m-8 text-center text-secondary">
          <p>No se pudo cargar la página. Intenta actualizar la aplicación.</p>
          <button className="mt-2 text-brand underline" onClick={() => window.location.reload()}>
            Actualizar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export const AppRoutes: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  if (
    user &&
    !user.has_password &&
    !['/setup-password', '/reset-password'].includes(location.pathname)
  ) {
    return <Navigate to="/setup-password" replace />;
  }

  const routes = (
    <Routes>
      {/* Ruta Pública / Autenticación */}
      <Route
        path="/login"
        element={
          user ? (
            <Navigate
              to={user.has_password ? '/clients' : '/setup-password'}
              replace
            />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route path="/setup-password" element={<SetupPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route path="/" element={<Navigate to="/clients" replace />} />

      {/* Rutas Protegidas Estándar */}
      <Route
        path="/clients"
        element={
          <ProtectedRoute requiredPermissions={['clients:read']}>
            <ClientsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/devices"
        element={
          <ProtectedRoute requiredPermissions={['devices:read']}>
            <DevicesPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/hardening"
        element={
          <ProtectedRoute requiredPermissions={['hardening:read']}>
            <HardeningPage />
          </ProtectedRoute>
        }
      />

      {/* Rutas protegidas por permisos administrativos */}
      <Route
        path="/users"
        element={
          <ProtectedRoute requiredPermissions={['users:read']}>
            <RoleGuard allowedRoles={ADMIN_ROLES}>
              <UsersPage />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      <Route
        path="/activities"
        element={
          <ProtectedRoute requiredPermissions={['activity:read']}>
            <RoleGuard allowedRoles={ADMIN_ROLES}>
              <ActivityPage />
            </RoleGuard>
          </ProtectedRoute>
        }
      />

      {/* Redirección de Retrocompatibilidad de /audit a /activities */}
      <Route
        path="/audit"
        element={<Navigate to="/activities" replace />}
      />

      {/* Ruta Comodín (Catch-all) */}
      <Route
        path="*"
        element={<Navigate to={user ? '/clients' : '/login'} replace />}
      />
    </Routes>
  );

  return (
    <PageErrorBoundary key={location.pathname}>
      <Suspense fallback={<div role="status" className="p-8 text-center text-secondary">Cargando página...</div>}>
        {routes}
      </Suspense>
    </PageErrorBoundary>
  );
};

export default AppRoutes;