import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../domains/auth/AuthContext';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: string[];
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ children, allowedRoles }) => {
  const { hasAnyRole, user } = useAuth();

  if (!user || !hasAnyRole(allowedRoles)) {
    return <Navigate to="/clients" replace />;
  }

  return <>{children}</>;
};

export default RoleGuard;
