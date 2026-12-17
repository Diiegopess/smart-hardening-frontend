import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DeviceHardwareDetails } from '../components/DeviceHardwareDetails';
import type { DeviceInterface } from '../device.types';

afterEach(cleanup);

describe('DeviceHardwareDetails', () => {
  it('shows detected VDOMs, interface roles and dedicated management ports without API capabilities', () => {
    const roles: DeviceInterface['role'][] = ['WAN', 'LAN', 'DMZ', 'UNDEFINED'];
    const interfaces: DeviceInterface[] = roles.map((role, index) => ({
      id: `interface-${index}`, device_id: 'device-1', name: `port${index}`,
      type: 'PHYSICAL', role,
      is_management: index === 3,
      created_at: '2026-01-01T00:00:00Z', last_synced_at: '2026-01-01T00:00:00Z',
    }));
    render(<DeviceHardwareDetails device={{
      platform_type: 'HARDWARE', hardware_model: 'FG-100E', has_disk: true, max_vdoms: 10,
      vdoms: ['root', 'SALES'], interfaces,
    }} />);
    expect(screen.getByText('FG-100E')).toBeInTheDocument();
    expect(screen.getByText('Con disco')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('VDOMs detectadas (2)')).toBeInTheDocument();
    expect(screen.queryByText('Capacidades de API')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Interfaces mapeadas del dispositivo' });
    for (const role of ['WAN', 'LAN', 'DMZ', 'Sin definir', 'MGMT']) {
      expect(within(table).getByText(role)).toBeInTheDocument();
    }
  });

  it('distinguishes false and zero from unknown values', () => {
    const { rerender } = render(<DeviceHardwareDetails device={{
      platform_type: 'VIRTUAL', has_disk: false, max_vdoms: 0,
    }} />);
    expect(screen.getByText('Virtual')).toBeInTheDocument();
    expect(screen.getByText('Sin disco')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('No se detectaron VDOMs.')).toBeInTheDocument();
    rerender(<DeviceHardwareDetails device={{ has_disk: null, max_vdoms: null }} />);
    expect(screen.getByText('No detectada')).toBeInTheDocument();
    expect(screen.getAllByText('No detectado')).toHaveLength(3);
  });

  it('distinguishes an empty discovered inventory from pending synchronization', () => {
    render(<DeviceHardwareDetails device={{}} pendingRegistration />);
    expect(screen.getByText('No se detectaron interfaces físicas, switches hardware ni agregadas.')).toBeInTheDocument();
  });
});
