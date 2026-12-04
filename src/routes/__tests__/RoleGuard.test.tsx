import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes, useLocation } from 'react-router-dom';
import { render, screen } from '../../../tests/test-utils';
import { clearAuthToken, setAuthToken } from '../../core/tokenHelper';
import type { AuthUser } from '../../domains/auth/auth.types';
import { useAuth } from '../../domains/auth/AuthContext';
import ProtectedRoute from '../ProtectedRoute';
import RoleGuard from '../RoleGuard';

vi.mock('../../domains/auth/AuthContext', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAuth: vi.fn(),
}));

const mockedUseAuth = vi.mocked(useAuth);

function createUser(roles: string[]): AuthUser {
  return {
    id: 'user-1',
    email: 'user@example.com',
    sub: 'user-1',
    full_name: 'Test User',
    has_password: true,
    is_superuser: false,
    permissions: [],
    roles,
    assigned_client_ids: [],
  };
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="current-location">{location.pathname}</p>;
}

function renderGuardedRoute() {
  return render(
    <Routes>
      <Route
        path="/protected"
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={['ADMIN']}>
              <p>protected content</p>
            </RoleGuard>
          </ProtectedRoute>
        }
      />
      <Route path="/login" element={<LocationProbe />} />
      <Route path="/clients" element={<LocationProbe />} />
    </Routes>,
    { initialEntries: ['/protected'] },
  );
}

describe('RoleGuard', () => {
  beforeEach(() => {
    clearAuthToken();
    mockedUseAuth.mockReset();
  });

  it('renders its children when the user has an allowed role', () => {
    setAuthToken('valid-token');
    mockedUseAuth.mockReturnValue({
      user: createUser(['ADMIN']),
      loading: false,
      hasPermission: vi.fn(() => false),
      hasAnyPermission: vi.fn(() => false),
      hasAnyRole: vi.fn((roles) => roles.includes('ADMIN')),
      login: vi.fn(),
      logout: vi.fn(),
      refreshUserProfile: vi.fn(),
    });

    renderGuardedRoute();

    expect(screen.getByText('protected content')).toBeInTheDocument();
  });

  it('redirects to /login when there is no active session', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      loading: false,
      hasPermission: vi.fn(() => false),
      hasAnyPermission: vi.fn(() => false),
      hasAnyRole: vi.fn(() => false),
      login: vi.fn(),
      logout: vi.fn(),
      refreshUserProfile: vi.fn(),
    });

    renderGuardedRoute();

    expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
  });

  it('redirects to /clients when the authenticated user lacks the required role', () => {
    setAuthToken('valid-token');
    mockedUseAuth.mockReturnValue({
      user: createUser(['USER']),
      loading: false,
      hasPermission: vi.fn(() => false),
      hasAnyPermission: vi.fn(() => false),
      hasAnyRole: vi.fn(() => false),
      login: vi.fn(),
      logout: vi.fn(),
      refreshUserProfile: vi.fn(),
    });

    renderGuardedRoute();

    expect(screen.getByTestId('current-location')).toHaveTextContent('/clients');
  });
});
