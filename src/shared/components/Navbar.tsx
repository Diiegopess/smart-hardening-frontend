import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../../domains/auth/AuthContext';
import { useTheme } from '../theme/themeContext';
import logo from '../../assets/brand/00_Log.png';

export interface NavbarProps {
  role?: string;
  email?: string;
}

export const Navbar: React.FC<NavbarProps> = ({ role, email }) => {
  const { user, logout, hasPermission, hasAnyRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const isAdministrator = hasAnyRole(['ADMIN', 'SUPERADMINISTRADOR']);
  const canReadUsers = isAdministrator && hasPermission('users:read');

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinkClasses =
    'navbar-link relative shrink-0 bg-transparent px-3 py-1 text-sm leading-4 font-medium text-foreground aria-[current=page]:text-brand transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand';

  return (
    <header className="app-navbar bg-surface border-b border-ui sticky top-0 z-50">
      <div className="flex flex-wrap items-center justify-between gap-[10.72px] px-8 py-[10.5px]">
        <Link to="/clients" className="block w-[128.64px] md:w-[160.8px] lg:w-[192.96px] max-w-full shrink-0">
          <img src={logo} alt="SmartHardening" className="w-full h-auto object-contain brightness-0 invert" />
        </Link>
        <nav aria-label="Navegación principal" className="min-w-0 flex-1 basis-64 border-l border-ui pl-4">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap">
          {hasPermission('clients:read') && (
            <NavLink to="/clients" className={navLinkClasses}>
              Clientes
            </NavLink>
          )}

          {hasPermission('devices:read') && (
            <NavLink to="/devices" className={navLinkClasses}>
              Dispositivos
            </NavLink>
          )}

          {hasPermission('hardening:read') && (
            <NavLink to="/hardening" className={navLinkClasses}>
              Hardening
            </NavLink>
          )}

          {canReadUsers && (
            <NavLink to="/users" className={navLinkClasses}>
              Usuarios
            </NavLink>
          )}

          {isAdministrator && hasPermission('activity:read') && (
            <NavLink to="/activities" className={navLinkClasses}>
              Actividad
            </NavLink>
          )}
          </div>
        </nav>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-[10.72px] min-w-0 max-w-full">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-secondary transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {theme === 'dark'
              ? <Sun className="h-4 w-4" aria-hidden="true" />
              : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          <div className="min-w-0 max-w-full break-words text-right">
            <p className="text-sm leading-4 font-semibold text-foreground">
              {role ?? (isAdministrator || user.is_superuser
                ? 'Administrador del Sistema'
                : user.roles.join(', ') || 'Usuario')}
            </p>
            <p className="text-xs leading-[13.5px] text-secondary">
              {email ?? (user.email || 'diiegopess@gmail.com')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className={`${navLinkClasses} cursor-pointer`}
          >
            Cerrar Sesión
          </button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;