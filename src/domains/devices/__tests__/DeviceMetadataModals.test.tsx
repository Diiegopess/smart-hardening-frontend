import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateDeviceModal } from '../components/CreateDeviceModal';
import { EditDeviceModal } from '../components/EditDeviceModal';
import type { ConnectivityCheckResult, DeviceResponse } from '../device.types';

const device: DeviceResponse = {
  id: 'device-1', name: 'Firewall', host: '192.0.2.1', port: 443,
  platform_type: 'HARDWARE', hardware_model: 'FG-100E', has_disk: true, max_vdoms: 10,
  api_capabilities: { 'system/interface': true },
  fortios_version: '7.4.3', serial_number: 'FG100E123', has_vdom_enabled: true, is_active: true,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  partitions: ['root', 'SALES', 'OLD'].map((name) => ({
    id: `partition-${name}`, device_id: 'device-1', client_id: null, name, kind: 'vdom' as const,
    is_root: name === 'root', is_active: name !== 'OLD',
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  })),
  interfaces: [{
    id: 'interface-1', device_id: 'device-1', name: 'mgmt', type: 'PHYSICAL', role: 'LAN',
    is_management: true, last_synced_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z',
  }],
};

const probe: ConnectivityCheckResult = {
  is_reachable: true, status_code: 200, detected_device_type: 'fortigate',
  serial_number: 'FG100E123', detected_version: '7.4.3', vdom_mode: 'multi-vdom',
  latency_ms: 10, error_message: null, platform_type: 'HARDWARE',
  hardware_model: 'FG-100E', has_disk: true, max_vdoms: 10,
  api_capabilities: { 'system/interface': true },
  vdoms: ['root', 'SALES'],
  interfaces: [{ name: 'wan1', type: 'PHYSICAL', role: 'WAN', is_management: false, vdom: 'SALES' }],
};

afterEach(cleanup);

describe('device metadata in modals', () => {
  it('displays saved VDOMs and interfaces in edit mode without sending them as edits', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<EditDeviceModal
      isOpen device={device} onClose={vi.fn()} onSubmit={onSubmit}
      onTestConnection={vi.fn()} onTestExistingConnection={vi.fn()}
    />);
    expect(screen.getByText('FG-100E')).toBeInTheDocument();
    expect(screen.queryByText('system/interface')).not.toBeInTheDocument();
    expect(screen.queryByText('Capacidades de API')).not.toBeInTheDocument();
    const vdoms = screen.getByRole('list', { name: 'VDOMs detectadas' });
    expect(within(vdoms).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['root', 'SALES']);
    expect(screen.getByRole('table', { name: 'Interfaces mapeadas del dispositivo' })).toBeInTheDocument();
    expect(screen.getByText('MGMT')).toBeInTheDocument();
    expect(screen.getByText('LAN')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('device-1', {
      name: 'Firewall', host: '192.0.2.1', port: 443, fortios_version: '7.4',
    }));
  });

  it('shows detected hardware after testing and preserves the registration payload', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onTest = vi.fn().mockResolvedValue(probe);
    render(<CreateDeviceModal
      isOpen clients={[]} onClose={vi.fn()} onSubmit={onSubmit} onTestConnection={onTest}
    />);
    fireEvent.change(screen.getByPlaceholderText('Ej: FW-Local-Bifrost'), { target: { value: 'New firewall' } });
    fireEvent.change(screen.getByPlaceholderText('172.20.69.249'), { target: { value: '192.0.2.1' } });
    fireEvent.change(screen.getByPlaceholderText('Pegar token global generado en FortiOS Admin'), {
      target: { value: 'valid-test-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Probar Conectividad' }));
    expect(await screen.findByText('FG-100E')).toBeInTheDocument();
    expect(screen.queryByText('system/interface')).not.toBeInTheDocument();
    expect(screen.getByText('VDOMs detectadas (2)')).toBeInTheDocument();
    const vdoms = screen.getByRole('list', { name: 'VDOMs detectadas' });
    expect(within(vdoms).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['root', 'SALES']);
    expect(screen.getByText('wan1')).toBeInTheDocument();
    expect(screen.getByText('WAN')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('SALES')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Dispositivo' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'New firewall', host: '192.0.2.1', port: 12443, fortios_version: '7.4',
      api_token: 'valid-test-token', client_id: null, is_active: true, platform_type: 'HARDWARE',
    }));
  });

  it('clears detected metadata when connection coordinates change', async () => {
    render(<CreateDeviceModal
      isOpen clients={[]} onClose={vi.fn()} onSubmit={vi.fn()}
      onTestConnection={vi.fn().mockResolvedValue(probe)}
    />);
    fireEvent.change(screen.getByPlaceholderText('172.20.69.249'), { target: { value: '192.0.2.1' } });
    fireEvent.change(screen.getByPlaceholderText('Pegar token global generado en FortiOS Admin'), {
      target: { value: 'valid-test-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Probar Conectividad' }));
    await screen.findByText('FG-100E');
    fireEvent.change(screen.getByPlaceholderText('172.20.69.249'), { target: { value: '192.0.2.2' } });
    expect(screen.queryByText('FG-100E')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar Dispositivo' })).toBeDisabled();
  });
});
