import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientDevicesModal } from '../components/ClientDevicesModal';
import { deviceService } from '../deviceService';
import type { DeviceResponse } from '../device.types';

vi.mock('../deviceService', () => ({
  deviceService: { getAllDevices: vi.fn() },
}));

const device: DeviceResponse = {
  id: 'device-1',
  name: 'FGT-Core',
  host: '10.0.0.1',
  port: 443,
  platform_type: 'HARDWARE',
  interfaces: [],
  fortios_version: '7.2.8',
  serial_number: 'FGT123',
  has_vdom_enabled: true,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  partitions: [],
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ClientDevicesModal', () => {
  it('muestra cuatro columnas sin estado y usa filas sin marcos de esquinas', async () => {
    vi.mocked(deviceService.getAllDevices).mockResolvedValue([
      device,
      {
        ...device,
        id: 'device-2',
        name: 'FGT-Offline',
        host: '',
        registration_source: 'config_file',
        is_active: false,
        has_vdom_enabled: false,
      },
    ]);
    const onClose = vi.fn();
    render(<ClientDevicesModal isOpen clientId="client-1" onClose={onClose} />);

    const table = await screen.findByRole('table');
    expect(deviceService.getAllDevices).toHaveBeenCalledWith('client-1');
    expect(table).toHaveClass('record-card-table', 'record-card-table-plain');
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
      .toEqual(['Nombre', 'Host / IP', 'Versión', 'Modo']);
    expect(within(table).queryByText('Estado')).not.toBeInTheDocument();
    expect(within(table).queryByTitle('Habilitado')).not.toBeInTheDocument();
    expect(within(table).queryByTitle('Deshabilitado')).not.toBeInTheDocument();
    expect(screen.getByText('10.0.0.1:443')).toBeInTheDocument();
    expect(screen.getByText('Offline (.conf)')).toBeInTheDocument();
    expect(screen.getByText('Multi-VDOM')).toBeInTheDocument();
    expect(screen.getByText('Standalone')).toBeInTheDocument();
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect(within(row).getAllByRole('cell').map((cell) => cell.getAttribute('data-label')))
        .toEqual(['Nombre', 'Host / IP', 'Versión', 'Modo']);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
