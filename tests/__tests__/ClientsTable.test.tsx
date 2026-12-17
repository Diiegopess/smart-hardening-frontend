import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ClientsTable from '../../src/domains/clients/components/ClientsTable';
import type { Client } from '../../src/domains/clients/client.types';

const client: Client = {
  id: 'client-1', name: 'Empresa de prueba', tax_id: '900123456',
  address: 'Calle 10', contact_email: 'contacto@example.com',
  contact_phone: '123456789', is_active: true, assigned_technicians: [],
  created_at: '2026-01-01', updated_at: '2026-01-01',
};

describe('ClientsTable: filas tarjeta', () => {
  it('conserva columnas semanticas, datos y etiquetas para tarjetas en movil', () => {
    render(<ClientsTable clients={[client]} />);
    const region = screen.getByRole('region', { name: 'Listado de clientes' });
    expect(region).toHaveClass('record-card-scroll');
    expect(region).toHaveAttribute('tabindex', '0');
    const table = within(region).getByRole('table');
    expect(table).toHaveClass('record-card-table');
    expect(within(table).getByRole('columnheader', { name: 'Opciones' })).toBeInTheDocument();
    expect(Array.from(table.querySelectorAll('col')).map((col) => col.style.width))
      .toEqual(['24%', '24%', '12%', '14%', '16%', '10%']);
    expect(within(table).getAllByRole('columnheader')).toHaveLength(6);
    expect(within(table).queryByRole('columnheader', { name: 'ID Fiscal' })).not.toBeInTheDocument();
    for (const header of within(table).getAllByRole('columnheader')) {
      expect(header).toHaveAttribute('scope', 'col');
    }
    expect(table.className).not.toContain('min-w-[');
    const headers = within(table).getAllByRole('columnheader');
    within(table).getAllByRole('cell').forEach((cell, index) => {
      expect(cell).toHaveAttribute('data-label', headers[index].textContent);
    });
    expect(screen.getByText(client.name)).toBeInTheDocument();
    expect(screen.queryByText('900123456')).not.toBeInTheDocument();
    expect(screen.getByText('contacto@example.com')).toBeInTheDocument();
    expect(screen.queryByText('123456789')).not.toBeInTheDocument();
    expect(screen.getByText('Habilitado')).toHaveClass('uppercase', 'font-bold', 'text-foreground');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('mantiene todas las acciones y su deshabilitacion durante una operacion', () => {
    const actions = {
      onEdit: vi.fn(), onToggleStatus: vi.fn(), onDelete: vi.fn(),
      onAssignTechnicians: vi.fn(), onViewDevices: vi.fn(),
    };
    const { rerender } = render(<ClientsTable clients={[client]} deviceCounts={{ [client.id]: 4 }} {...actions} />);
    expect(screen.getByRole('button', { name: '4 dispositivos' })).not.toHaveClass('border', 'rounded-full', 'shadow-sm');
    expect(screen.getByRole('button', { name: '0 asignados' })).not.toHaveClass('border', 'rounded-full', 'shadow-sm');
    for (const [label, handler] of [
      ['Editar', actions.onEdit], ['Deshabilitar', actions.onToggleStatus],
      ['Eliminar', actions.onDelete], ['0 asignados', actions.onAssignTechnicians],
      ['4 dispositivos', actions.onViewDevices],
    ] as const) {
      const isMenuAction = ['Editar', 'Deshabilitar', 'Eliminar'].includes(label);
      if (isMenuAction) fireEvent.click(screen.getByRole('button', { name: `Más opciones de ${client.name}` }));
      fireEvent.click(screen.getByRole(isMenuAction ? 'menuitem' : 'button', { name: label }));
      expect(handler).toHaveBeenCalledExactlyOnceWith(client);
    }
    rerender(<ClientsTable clients={[client]} {...actions} actionLoadingId={client.id} />);
    fireEvent.click(screen.getByRole('button', { name: `Más opciones de ${client.name}` }));
    for (const name of ['Editar', 'Deshabilitar', 'Eliminar']) {
      expect(screen.getByRole('menuitem', { name })).toBeDisabled();
    }
  });

  it('conserva el estado vacio y los datos de contacto desconocidos', () => {
    const { rerender } = render(<ClientsTable clients={[]} />);
    expect(screen.getByText('No se encontraron clientes registrados.')).toBeInTheDocument();
    rerender(<ClientsTable clients={[{
      ...client, tax_id: null, contact_email: null, is_active: false,
    }]} />);
    expect(screen.getByText('Sin correo')).toBeInTheDocument();
    expect(screen.queryByText('123456789')).not.toBeInTheDocument();
    expect(screen.queryByText('N/A')).not.toBeInTheDocument();
    expect(screen.getByText('Deshabilitado')).toHaveClass('text-amber-700');
    expect(screen.getByText('Deshabilitado')).not.toHaveClass('border', 'rounded-full', 'bg-amber-100');
  });
});
