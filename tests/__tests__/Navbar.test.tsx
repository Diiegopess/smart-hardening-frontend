import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import Navbar from '../../src/shared/components/Navbar';
import { ThemeProvider } from '../../src/shared/theme/ThemeProvider';
import { useAuth } from '../../src/domains/auth/AuthContext';
import type { AuthUser } from '../../src/domains/auth/auth.types';

vi.mock('../../src/domains/auth/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const user: AuthUser = {
  id: 'admin',
  sub: 'admin',
  email: 'diiegopess@gmail.com',
  full_name: 'Diego',
  has_password: true,
  is_superuser: false,
  permissions: ['clients:read', 'users:read'],
  roles: ['ADMIN'],
  assigned_client_ids: [],
};

function authFor(profile: AuthUser | null): ReturnType<typeof useAuth> {
  return {
    user: profile,
    loading: false,
    hasPermission: (permission) => Boolean(profile?.permissions.includes(permission)),
    hasAnyPermission: (permissions) =>
      permissions.some((permission) => Boolean(profile?.permissions.includes(permission))),
    hasAnyRole: (roles) => Boolean(profile?.roles.some((role) => roles.includes(role))),
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    refreshUserProfile: vi.fn(),
  };
}

const renderWithTheme = (ui: ReactNode) =>
  render(<ThemeProvider>{ui}</ThemeProvider>);

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
  vi.mocked(useAuth).mockReturnValue(authFor(user));
});

describe('Navbar', () => {
  it('muestra el logo, los datos de sesion y las clases solicitadas', () => {
    renderWithTheme(<MemoryRouter><Navbar /></MemoryRouter>);

    const logo = screen.getByRole('img', { name: 'SmartHardening' });
    expect(logo).toHaveAttribute('src', expect.stringContaining('00_Log.png'));
    expect(logo).toHaveClass('w-full', 'h-auto', 'object-contain');
    const brandLink = screen.getByRole('link', { name: 'SmartHardening' });
    expect(brandLink).toHaveAttribute('href', '/clients');
    expect(brandLink).toHaveClass('w-[128.64px]', 'md:w-[160.8px]', 'lg:w-[192.96px]', 'max-w-full', 'shrink-0');
    expect(brandLink.parentElement).toHaveClass('flex', 'flex-wrap', 'items-center', 'gap-[10.72px]', 'px-8', 'py-[10.5px]');
    expect(screen.getByRole('banner')).toHaveClass('border-b', 'border-ui');
    const role = screen.getByText('Administrador del Sistema');
    expect(role).toHaveClass('font-semibold', 'text-foreground');
    expect(role.parentElement).toHaveClass('text-right');
    expect(role.parentElement).toHaveClass('min-w-0', 'max-w-full', 'break-words');
    expect(screen.getByText(user.email)).toHaveClass('text-xs', 'leading-[13.5px]', 'text-secondary');
    const logoutButton = screen.getByRole('button', { name: 'Cerrar Sesión' });
    expect(logoutButton).toHaveClass(
      'navbar-link', 'bg-transparent', 'text-foreground', 'px-3', 'py-1', 'text-sm', 'leading-4',
      'focus-visible:outline', 'focus-visible:outline-2',
    );
    expect(logoutButton).not.toHaveClass('bg-red-50', 'rounded-lg', 'border');
    expect(logoutButton).not.toHaveAttribute('aria-current');
    expect(brandLink.parentElement).toContainElement(logoutButton);
    const navigation = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(navigation.parentElement).toBe(brandLink.parentElement);
    expect(brandLink.nextElementSibling).toBe(navigation);
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(navigation).toHaveClass('border-l', 'border-ui', 'pl-4');
    expect(navigation.firstElementChild).toHaveClass('overflow-x-auto', 'whitespace-nowrap');
    expect(navigation).not.toContainElement(logoutButton);
  });

  it('permite personalizar el rol y el correo con props', () => {
    renderWithTheme(
      <MemoryRouter><Navbar role="Operador" email="operador@example.com" /></MemoryRouter>,
    );
    expect(screen.getByText('Operador')).toBeInTheDocument();
    expect(screen.getByText('operador@example.com')).toBeInTheDocument();
    expect(screen.queryByText(user.email)).not.toBeInTheDocument();
  });

  it('conserva los enlaces protegidos por permisos', () => {
    renderWithTheme(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Clientes' })).toHaveAttribute('href', '/clients');
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/users');
    expect(screen.queryByRole('link', { name: 'Dispositivos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Actividad' })).not.toBeInTheDocument();
  });

  it('muestra el rol real y no habilita enlaces administrativos para otros roles', () => {
    vi.mocked(useAuth).mockReturnValue(authFor({ ...user, roles: ['OPERADOR'] }));
    renderWithTheme(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getByText('OPERADOR')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
  });

  it('actualiza aria-current al navegar sin agregar elementos decorativos', () => {
    renderWithTheme(<MemoryRouter initialEntries={['/clients']}><Navbar /></MemoryRouter>);
    const clients = screen.getByRole('link', { name: 'Clientes' });
    const users = screen.getByRole('link', { name: 'Usuarios' });
    expect(clients).toHaveAttribute('aria-current', 'page');
    expect(users).not.toHaveAttribute('aria-current');
    for (const link of [clients, users]) {
      expect(link).toHaveClass(
        'navbar-link', 'relative', 'bg-transparent', 'text-foreground',
        'aria-[current=page]:text-brand',
      );
      expect(link).not.toHaveClass('text-brand');
    }
    expect(clients).not.toHaveClass('rounded-md', 'bg-brand');
    expect(clients.children).toHaveLength(0);
    fireEvent.click(users);
    expect(users).toHaveAttribute('aria-current', 'page');
    expect(clients).not.toHaveAttribute('aria-current');
  });

  it('marca Actividad como activa en su ruta final y conserva el foco de teclado', () => {
    vi.mocked(useAuth).mockReturnValue(authFor({
      ...user, permissions: [...user.permissions, 'activity:read'],
    }));
    renderWithTheme(<MemoryRouter initialEntries={['/activities']}><Navbar /></MemoryRouter>);
    const audit = screen.getByRole('link', { name: 'Actividad' });
    expect(screen.queryByRole('link', { name: 'Auditoría' })).not.toBeInTheDocument();
    expect(audit).toHaveAttribute('href', '/activities');
    expect(audit).toHaveAttribute('aria-current', 'page');
    for (const name of ['Clientes', 'Usuarios', 'Actividad']) {
      expect(screen.getByRole('link', { name })).toHaveClass(
        'focus-visible:outline', 'focus-visible:outline-2',
        'focus-visible:outline-offset-[-2px]', 'focus-visible:outline-brand',
      );
    }
  });

  it('no muestra la barra sin una sesion autenticada', () => {
    vi.mocked(useAuth).mockReturnValue(authFor(null));
    const { container } = renderWithTheme(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });

  it('cierra la sesion y navega al login', async () => {
    const auth = authFor(user);
    vi.mocked(useAuth).mockReturnValue(auth);
    renderWithTheme(
      <MemoryRouter initialEntries={['/devices']}>
        <Navbar />
        <Routes>
          <Route path="/devices" element={<p>Inicio</p>} />
          <Route path="/login" element={<p>Ingresar</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Sesión' }));
    await waitFor(() => expect(auth.logout).toHaveBeenCalledOnce());
    expect(await screen.findByText('Ingresar')).toBeInTheDocument();
  });

  it('permite cambiar el tema desde la barra superior', () => {
    renderWithTheme(<MemoryRouter><Navbar /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo oscuro' }));

    expect(screen.getByRole('button', { name: 'Cambiar a modo claro' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem('smart-hardening-theme')).toBe('dark');
  });
});
