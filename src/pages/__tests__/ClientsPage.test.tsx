import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ClientsPage from '../ClientsPage';
import type { Client } from '../../domains/clients/client.types';
import * as clientService from '../../domains/clients/clientService';
import { deviceService } from '../../domains/devices/deviceService';
vi.mock('../../domains/devices/deviceService', () => ({
  deviceService: { getClientDeviceCount: vi.fn() },
}));

const permissions = vi.hoisted(() => ({
  granted: new Set<string>(), roles: [] as string[], isSuperuser: true,
}));
vi.mock('../../domains/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { is_superuser: permissions.isSuperuser, permissions: [...permissions.granted] },
    hasPermission: (permission: string) => permissions.granted.has(permission),
    hasAnyRole: (roles: string[]) => permissions.roles.some((role) => roles.includes(role)),
  }),
}));
vi.mock('../../domains/clients/clientService', () => ({
  fetchClients: vi.fn(), updateClient: vi.fn(), createClient: vi.fn(),
}));
vi.mock('../../domains/clients/components/AssignTechniiciansModal', () => ({
  default: () => null,
}));
vi.mock('../../domains/devices/components/ClientDevicesModal', () => ({
  default: () => null,
}));

const client: Client = {
  id: 'client-1', name: 'Empresa original', tax_id: '900123456',
  contact_email: 'contacto@example.com', contact_phone: '3001234567',
  address: 'Calle 10', is_active: true, assigned_technicians: [],
  created_at: '', updated_at: '',
};

beforeEach(() => {
  vi.resetAllMocks();
  permissions.granted = new Set(['clients:update']);
  permissions.roles = [];
  permissions.isSuperuser = true;
  vi.mocked(clientService.fetchClients).mockResolvedValue([client]);
});

describe('ClientsPage edicion', () => {
  it('muestra el recuento real y permite abrir los dispositivos sin estilo de boton', async () => {
    permissions.granted = new Set(['devices:read']);
    vi.mocked(deviceService.getClientDeviceCount).mockResolvedValue(4);
    render(<ClientsPage />);
    expect(await screen.findByRole('button', { name: '4 dispositivos' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveClass('record-card-table', 'record-card-table-plain');
    expect(deviceService.getClientDeviceCount).toHaveBeenCalledWith(client.id);
  });

  it('informa un fallo de recuento sin mostrar cero dispositivos', async () => {
    permissions.granted = new Set(['devices:read']);
    vi.mocked(deviceService.getClientDeviceCount).mockRejectedValue(new Error('Error de red'));
    render(<ClientsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Error de red');
    expect(screen.getByRole('button', { name: 'Recuento no disponible' })).toBeInTheDocument();
    expect(screen.queryByText('0 dispositivos')).not.toBeInTheDocument();
  });

  it('quita el titulo visible y guarda datos precargados sin perder el registro', async () => {
    vi.mocked(clientService.updateClient).mockResolvedValue({ ...client, name: 'Empresa editada', contact_email: null });
    render(<ClientsPage />);
    fireEvent.click(await screen.findByRole('button', { name: `Más opciones de ${client.name}` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar' }));
    expect(screen.queryByText('Gestión de Clientes')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Clientes' })).toHaveClass('sr-only');
    const dialog = screen.getByRole('dialog', { name: 'Editar Cliente' });
    expect(within(dialog).getByLabelText('ID Fiscal / NIT / RFC')).toHaveValue(client.tax_id);
    expect(within(dialog).getByLabelText('Teléfono')).toHaveValue(client.contact_phone);
    fireEvent.change(within(dialog).getByLabelText('Nombre / Razón Social *'), { target: { value: ' Empresa editada ' } });
    fireEvent.change(within(dialog).getByLabelText('Correo Electrónico de Contacto'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(clientService.updateClient).toHaveBeenCalledWith(client.id, {
      name: 'Empresa editada', tax_id: client.tax_id, contact_phone: client.contact_phone,
      contact_email: null, address: client.address, is_active: true,
    });
    expect(screen.getByText('Empresa editada')).toBeInTheDocument();
    expect(screen.queryByText('contacto@example.com')).not.toBeInTheDocument();
  });

  it('muestra errores y conserva el formulario abierto para reintentar', async () => {
    vi.mocked(clientService.updateClient).mockRejectedValue(new Error('No se pudo guardar'));
    render(<ClientsPage />);
    fireEvent.click(await screen.findByRole('button', { name: `Más opciones de ${client.name}` }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Cliente' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  });

  it('no permite editar sin clients:update y conserva el listado', async () => {
    permissions.granted = new Set();
    render(<ClientsPage />);
    await screen.findByText(client.name);
    expect(screen.queryByRole('button', { name: `Más opciones de ${client.name}` })).not.toBeInTheDocument();
    expect(clientService.updateClient).not.toHaveBeenCalled();
  });

  it('conserva el registro de clientes con formulario limpio', async () => {
    permissions.granted = new Set(['clients:create']);
    vi.mocked(clientService.createClient).mockResolvedValue({ ...client, id: 'client-2', name: 'Nueva empresa' });
    render(<ClientsPage />);
    await screen.findByText(client.name);
    const administration = screen.getByRole('region', { name: 'Administración de clientes' });
    expect(administration).toHaveClass('border', 'border-ui', 'bg-surface', 'font-sans');
    expect(administration).not.toHaveClass('corner-card');
    expect(administration).not.toHaveClass('rounded-xl');
    expect(administration).toHaveAccessibleDescription(
      'Registra organizaciones y administra sus datos, técnicos y dispositivos asignados.',
    );
    expect(within(administration).getByRole('heading')).toHaveClass('text-lg', 'font-bold', 'text-brand');
    expect(within(administration).getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Refrescar' })).not.toBeInTheDocument();
    fireEvent.click(within(administration).getByRole('button', { name: 'Registrar cliente' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar Nuevo Cliente' });
    expect(within(dialog).getByLabelText('Nombre / Razón Social *')).toHaveValue('');
    fireEvent.change(within(dialog).getByLabelText('Nombre / Razón Social *'), { target: { value: 'Nueva empresa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear Cliente' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Nueva empresa')).toBeInTheDocument();
    expect(clientService.createClient).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nueva empresa' }));
  });

  it.each(['ADMIN', 'SUPERADMINISTRADOR'])('muestra la tarjeta para el rol %s', async (role) => {
    permissions.isSuperuser = false;
    permissions.roles = [role];
    permissions.granted = new Set(['clients:create']);
    render(<ClientsPage />);
    await screen.findByText(client.name);
    expect(screen.getByRole('region', { name: 'Administración de clientes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar cliente' })).toBeInTheDocument();
  });

  it('oculta la tarjeta a no administradores incluso con permiso de creacion', async () => {
    permissions.isSuperuser = false;
    permissions.roles = ['TECNICO'];
    permissions.granted = new Set(['clients:create']);
    render(<ClientsPage />);
    await screen.findByText(client.name);
    expect(screen.queryByRole('region', { name: 'Administración de clientes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar cliente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refrescar' })).not.toBeInTheDocument();
  });

  it('mantiene la tarjeta administrativa sin permitir registro cuando falta clients:create', async () => {
    render(<ClientsPage />);
    await screen.findByText(client.name);
    expect(screen.getByRole('region', { name: 'Administración de clientes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar cliente' })).not.toBeInTheDocument();
  });
});
