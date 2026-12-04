import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UsersPage from '../UsersPage';
import UsersTable from '../../domains/users/components/UsersTable';
import type { User } from '../../domains/users/user.types';

const mocks = vi.hoisted(() => ({
  admin: true, changeUserRole: vi.fn(), toggleUserStatus: vi.fn(), refetch: vi.fn(),
}));
vi.mock('../../domains/auth/AuthContext', () => ({
  useAuth: () => ({ user: { sub: 'self', is_superuser: mocks.admin }, hasAnyRole: () => mocks.admin }),
}));
const user: User = {
  id: 'other', email: 'user@example.com', full_name: 'Usuario de prueba',
  is_active: true, is_superuser: false, approval_status: 'APPROVED',
  roles: [{ id: 'role-user', name: 'USER', description: null, permissions: [] }],
  created_at: '', updated_at: '',
};
vi.mock('../../domains/users/useUsers', () => ({
  useUsers: () => ({
    users: [user], loading: false, error: null, actionLoadingId: null,
    refetch: mocks.refetch, changeUserRole: mocks.changeUserRole, toggleUserStatus: mocks.toggleUserStatus,
  }),
}));
beforeEach(() => { vi.clearAllMocks(); mocks.admin = true; });

describe('UsersPage estilo uniforme', () => {
  it('usa ambar para el estado deshabilitado de usuarios y sus opciones', () => {
    render(<UsersTable users={[{ ...user, is_active: false }]} onToggleStatus={mocks.toggleUserStatus} />);
    const status = screen.getByRole('button', { name: 'Estado Deshabilitado de user@example.com' });
    expect(status).toHaveClass('text-amber-700', 'bg-transparent', 'uppercase', 'font-bold');
    fireEvent.click(status);
    expect(screen.getByRole('button', { name: /^Deshabilitado/ })).toHaveClass('text-amber-700');
  });

  it('muestra el rol propio SUPERADMINISTRADOR sin enmarcado y sin habilitar su edicion', () => {
    render(<UsersTable
      users={[{ ...user, is_superuser: true, roles: [{ ...user.roles[0], name: 'SUPERADMINISTRADOR' }] }]}
      currentUserId={user.id}
      currentUserIsSuperuser
    />);
    const role = screen.getByText('SUPERADMINISTRADOR');
    expect(role).toHaveClass('text-xs', 'font-medium', 'text-brand');
    expect(role).not.toHaveClass('border', 'rounded-full', 'bg-muted', 'px-3', 'py-1');
    expect(screen.queryByRole('button', { name: 'SUPERADMINISTRADOR' })).not.toBeInTheDocument();
  });

  it('usa tarjeta administrativa rectangular y tabla con etiquetas responsive', () => {
    render(<UsersPage />);
    const card = screen.getByRole('region', { name: 'Administración de usuarios' });
    expect(card).toHaveClass('border', 'font-sans', 'bg-surface');
    expect(card).not.toHaveClass('rounded-xl');
    expect(card).toHaveAccessibleDescription(/Administra las cuentas/);
    fireEvent.click(within(card).getByRole('button', { name: 'Refrescar' }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
    expect(screen.getByRole('table')).toHaveClass('record-card-table', 'record-card-table-plain');
    expect(screen.getByText('Aprobado')).toHaveClass('font-bold', 'uppercase', 'text-foreground');
    expect(screen.getByText('Aprobado')).not.toHaveClass('border', 'rounded-full', 'bg-emerald-100', 'px-2.5', 'py-0.5');
    expect(Array.from(screen.getByRole('table').querySelectorAll('col')).map((col) => col.style.width))
      .toEqual(['24%', '30%', '18%', '14%', '14%']);
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(5);
    screen.getAllByRole('cell').forEach((cell, index) => {
      expect(cell).toHaveAttribute('data-label', headers[index].textContent);
      expect(headers[index]).toHaveAttribute('scope', 'col');
    });
  });

  it('mantiene los cambios de rol y estado con controles sin fondo ni borde', async () => {
    render(<UsersPage />);
    const role = screen.getByRole('button', { name: 'Usuario' });
    expect(role).toHaveClass('bg-transparent');
    expect(role).not.toHaveClass('border', 'rounded-full', 'shadow-sm');
    fireEvent.click(role);
    fireEvent.click(screen.getByRole('button', { name: 'Técnico' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(mocks.changeUserRole).toHaveBeenCalledWith(user, 'TECHNICIAN');
    const status = screen.getByRole('button', { name: 'Estado Habilitado de user@example.com' });
    expect(status).toHaveClass('text-foreground', 'uppercase', 'font-bold');
    expect(status).toHaveClass('bg-transparent');
    expect(status).not.toHaveClass('border', 'rounded-full');
    fireEvent.click(status);
    fireEvent.click(screen.getByRole('button', { name: 'Deshabilitado' }));
    expect(mocks.toggleUserStatus).toHaveBeenCalledWith(user);
  });

  it('no muestra la tarjeta administrativa a otros roles', () => {
    mocks.admin = false;
    render(<UsersPage />);
    expect(screen.queryByRole('region', { name: 'Administración de usuarios' })).not.toBeInTheDocument();
  });
});
