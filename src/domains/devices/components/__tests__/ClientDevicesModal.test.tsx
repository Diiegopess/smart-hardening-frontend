import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ClientDevicesModal from '../ClientDevicesModal';
import { deviceService } from '../../deviceService';
import type { DeviceResponse } from '../../device.types';

vi.mock('../../deviceService', () => ({ deviceService: { getAllDevices: vi.fn() } }));

it('conserva los nombres completos en una sola linea en dispositivos del cliente', async () => {
  const device: DeviceResponse = {
    id: 'device-1', name: 'FW_LA_BELLEZA', host: null, port: null,
    platform_type: 'HARDWARE', fortios_version: '7.4.11', serial_number: null,
    has_vdom_enabled: false, is_active: true, created_at: '', updated_at: '',
    partitions: [], interfaces: [],
  };
  vi.mocked(deviceService.getAllDevices).mockResolvedValue([device, { ...device, id: 'device-2', name: 'FW_CUSIANA', has_vdom_enabled: true, is_active: false }]);
  render(<ClientDevicesModal isOpen clientId="client-1" onClose={vi.fn()} />);
  expect(await screen.findByText('FW_LA_BELLEZA')).toHaveClass('whitespace-nowrap');
  expect(screen.getByText('FW_CUSIANA')).toHaveClass('whitespace-nowrap');
  expect(screen.getByText('Multi-VDOM')).toHaveClass('text-purple-700');
  expect(screen.getByText('Standalone')).toHaveClass('text-secondary');
  for (const mode of ['Multi-VDOM', 'Standalone']) {
    expect(screen.getByText(mode)).not.toHaveClass('border', 'rounded', 'bg-purple-50', 'bg-muted');
  }
  expect(screen.getByRole('table')).toHaveClass('table-auto');
  expect(deviceService.getAllDevices).toHaveBeenCalledWith('client-1');
});
