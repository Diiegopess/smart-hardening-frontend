import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../domains/auth/AuthContext';
import Spinner from '../shared/components/Spinner';
import { getAuthToken } from '../core/tokenHelper';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireSuperuser?: boolean;
  requiredPermissions?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireSuperuser = false,
  requiredPermissions,
}) => {
  const { loading, user, hasAnyPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  // Si no está autenticado, va al login
  if (!getAuthToken() || !user) {
    return <Navigate to="/login" replace />;
  }

  if (
    (requireSuperuser && !user.is_superuser) ||
    (requiredPermissions?.length && !hasAnyPermission(requiredPermissions))
  ) {
    if (location.pathname !== '/clients') {
      return <Navigate to="/clients" replace />;
    }
    return (
      <div role="alert" className="m-8 rounded-lg border border-rose-200 bg-rose-50 p-4 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
        No tienes permisos para acceder a Clientes. Contacta al administrador para solicitar acceso.
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;