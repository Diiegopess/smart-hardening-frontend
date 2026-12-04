import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../domains/auth/AuthContext';
import { clearAuthToken, setAuthToken } from '../../core/tokenHelper';
import { AppRoutes } from '../AppRoutes';

const activityModule = vi.hoisted(() => {
  let resolve!: () => void;
  const ready = new Promise<void>((complete) => { resolve = complete; });
  return { ready, resolve, load: vi.fn() };
});

vi.mock('../../domains/auth/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../pages/LoginPage', () => ({ LoginPage: () => <p>Login</p> }));
vi.mock('../../pages/DevicesPage', () => ({ DevicesPage: () => <p>Inventario de dispositivos</p> }));
vi.mock('../../pages/ClientsPage', () => ({ ClientsPage: () => <p>Clientes</p> }));
vi.mock('../../pages/UsersPage', () => { throw new Error('Error de descarga'); });
vi.mock('../../pages/ActivityPage', async () => {
  activityModule.load();
  await activityModule.ready;
  return { ActivityPage: () => <p>Actividad</p> };
});
vi.mock('../../pages/HardeningPage', () => ({ HardeningPage: () => <p>Hardening</p> }));
vi.mock('../../pages/ResetPasswordPage', () => ({ ResetPasswordPage: () => <p>Restablecer</p> }));

function LocationProbe() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

function renderRoute(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  clearAuthToken();
  setAuthToken('test-token');
  vi.mocked(useAuth).mockReturnValue({
    user: {
      id: 'user', sub: 'user', email: 'user@example.com', full_name: 'User',
      has_password: true, is_superuser: false, permissions: ['clients:read'],
      roles: ['USER'], assigned_client_ids: [],
    },
    loading: false,
    hasPermission: (permission) => permission === 'clients:read',
    hasAnyPermission: (permissions) => permissions.includes('clients:read'),
    hasAnyRole: () => false,
    login: vi.fn(), logout: vi.fn(), refreshUserProfile: vi.fn(),
  });
});

describe('AppRoutes: inicio en Clientes', () => {
  it.each(['/', '/login', '/dashboard', '/ruta-inexistente', '/setup-password'])(
    'redirige %s a Clientes para una sesion con contrasena',
    async (path) => {
      renderRoute(path);
      expect(await screen.findByText('Clientes')).toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent('/clients');
    },
  );

  it('envia al login a los visitantes de la raiz', async () => {
    const auth = vi.mocked(useAuth)();
    vi.mocked(useAuth).mockReturnValue({ ...auth, user: null });
    clearAuthToken();
    renderRoute('/');
    expect(await screen.findByText('Login')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('conserva la configuracion obligatoria de contrasena', async () => {
    const auth = vi.mocked(useAuth)();
    if (!auth.user) throw new Error('Se requiere el usuario de prueba');
    vi.mocked(useAuth).mockReturnValue({
      ...auth, user: { ...auth.user, has_password: false },
    });
    renderRoute('/login');
    expect(await screen.findByText('Configura tu cuenta')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/setup-password');
  });

  it('muestra acceso denegado sin redirigir en bucle si falta clients:read', async () => {
    const auth = vi.mocked(useAuth)();
    vi.mocked(useAuth).mockReturnValue({ ...auth, hasAnyPermission: () => false });
    renderRoute('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permisos');
    expect(screen.getByTestId('location')).toHaveTextContent('/clients');
    expect(screen.queryByText('Clientes')).not.toBeInTheDocument();
  });

  it('redirige al inicio cuando se deniega acceso a otra seccion', async () => {
    renderRoute('/devices');
    expect(await screen.findByText('Clientes')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/clients');
  });

  it('mantiene Dispositivos accesible para usuarios con permiso', async () => {
    const auth = vi.mocked(useAuth)();
    vi.mocked(useAuth).mockReturnValue({ ...auth, hasAnyPermission: () => true });
    renderRoute('/devices');
    expect(await screen.findByText('Inventario de dispositivos')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/devices');
  });

  it('carga una pagina protegida solo con permiso y muestra el estado de carga', async () => {
    const auth = vi.mocked(useAuth)();
    const { unmount } = render(
      <MemoryRouter initialEntries={['/activities']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Clientes')).toBeInTheDocument();
    expect(activityModule.load).not.toHaveBeenCalled();
    unmount();

    vi.mocked(useAuth).mockReturnValue({
      ...auth,
      hasAnyPermission: () => true,
      hasAnyRole: () => true,
    });
    renderRoute('/activities');
    expect(screen.getByRole('status')).toHaveTextContent('Cargando página...');
    await act(async () => { activityModule.resolve(); });
    expect(await screen.findByText('Actividad')).toBeInTheDocument();
    expect(activityModule.load).toHaveBeenCalledOnce();
  });

  it('informa si falla la carga de una pagina', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const auth = vi.mocked(useAuth)();
      vi.mocked(useAuth).mockReturnValue({
        ...auth,
        hasAnyPermission: () => true,
        hasAnyRole: () => true,
      });
      renderRoute('/users');
      expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar la página');
      expect(screen.getByRole('button', { name: 'Actualizar' })).toBeInTheDocument();
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});
