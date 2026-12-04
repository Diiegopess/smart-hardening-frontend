import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../../core/api/apiClient';
import { deviceService } from '../deviceService';

vi.mock('../../../core/api/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const client = vi.mocked(apiClient);
const response = {
  id: 'device-1',
  name: 'Firewall',
  host: '192.0.2.1',
  port: 443,
  platform_type: 'virtual',
  hardware_model: 'FG-VM',
  has_disk: false,
  max_vdoms: 0,
  api_capabilities: {
    'system/interface': { endpoint: 'cmdb/system/interface', params: {}, scope_context: 'vdom' },
    'log.disk/setting': false,
  },
  fortios_version: '7.4.3',
  serial_number: 'FGVM123',
  has_vdom_enabled: true,
  is_active: true,
  partitions: [],
  interfaces: [{
    id: 'interface-1', device_id: 'device-1', partition_id: null,
    name: 'wan1', type: 'physical', role: 'wan', is_management: false,
    created_at: '2026-01-01T00:00:00Z', last_synced_at: '2026-01-02T00:00:00Z',
  }],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
};

beforeEach(() => vi.resetAllMocks());

describe('device response normalization', () => {
  it('adapts catalog capabilities and lowercase enums without losing false or zero', async () => {
    client.post.mockResolvedValue({ data: response });
    const payload = { name: 'Firewall', host: '192.0.2.1', api_token: 'secret-token' };
    const device = await deviceService.createDevice(payload);

    expect(client.post).toHaveBeenCalledWith('/devices', payload);
    expect(device).toMatchObject({
      platform_type: 'VIRTUAL', hardware_model: 'FG-VM', has_disk: false, max_vdoms: 0,
      api_capabilities: { 'system/interface': true, 'log.disk/setting': false },
      interfaces: [{ name: 'wan1', type: 'PHYSICAL', role: 'WAN', partition_id: null }],
    });
    expect(response.platform_type).toBe('virtual');
    expect(response.interfaces[0].role).toBe('wan');
  });

  it('serializes the optional detected platform in lowercase for the backend', async () => {
    client.post.mockResolvedValue({ data: response });
    const payload = {
      name: 'Firewall', host: '192.0.2.1', api_token: 'secret-token', platform_type: 'VIRTUAL' as const,
    };
    await deviceService.createDevice(payload);
    expect(client.post).toHaveBeenCalledWith('/devices', { ...payload, platform_type: 'virtual' });
    expect(payload.platform_type).toBe('VIRTUAL');
  });

  it('preserves update signatures, nulls and boolean capability maps', async () => {
    client.patch.mockResolvedValue({ data: {
      ...response, hardware_model: null, has_disk: null, max_vdoms: null,
      platform_type: 'HARDWARE', api_capabilities: { supported: true, unsupported: false },
      interfaces: undefined,
    } });
    const payload = { name: 'Renamed', client_id: null };
    const device = await deviceService.updateDevice('device-1', payload);
    expect(client.patch).toHaveBeenCalledWith('/devices/device-1', payload);
    expect(device).toMatchObject({
      platform_type: 'HARDWARE', hardware_model: null, has_disk: null, max_vdoms: null,
      api_capabilities: { supported: true, unsupported: false }, interfaces: [],
    });
  });

  it('normalizes both list and detail reads', async () => {
    client.get.mockResolvedValueOnce({ data: [response] }).mockResolvedValueOnce({ data: response });
    const devices = await deviceService.getDevices(5, 10, 'client-1');
    const device = await deviceService.getDeviceById('device-1');
    expect(client.get).toHaveBeenNthCalledWith(1, '/devices', {
      params: { skip: 5, limit: 10, client_id: 'client-1' },
    });
    expect(device).toEqual(devices[0]);
    expect(device.interfaces[0].type).toBe('PHYSICAL');
  });

  it('loads all device pages for unpaged views', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      ...response,
      id: `device-${index}`,
    }));
    const finalPage = [{ ...response, id: 'device-100' }];
    client.get
      .mockResolvedValueOnce({ data: firstPage })
      .mockResolvedValueOnce({ data: finalPage });

    const devices = await deviceService.getAllDevices('client-1');

    expect(devices).toHaveLength(101);
    expect(client.get).toHaveBeenNthCalledWith(1, '/devices', {
      params: { skip: 0, limit: 100, client_id: 'client-1' },
    });
    expect(client.get).toHaveBeenNthCalledWith(2, '/devices', {
      params: { skip: 100, limit: 100, client_id: 'client-1' },
    });
  });

  it.each([null, undefined, {}])('preserves unknown or empty capabilities: %s', async (capabilities) => {
    client.get.mockResolvedValue({ data: { ...response, api_capabilities: capabilities } });
    expect((await deviceService.getDeviceById('device-1')).api_capabilities).toEqual(capabilities);
  });

  it('preserves additional offline response fields during registration and refresh', async () => {
    const offline = {
      ...response, host: null, port: null, registration_source: 'config_file',
      detected_model: 'FG-VM', detected_build: '1234', detected_partitions: ['root'],
      initial_audits: [{ report_id: 'r-1', profile_id: 'p-1', profile_name: 'CIS', score: 90 }],
      previous_fortios_version: '7.2.8', added_partitions: [], deactivated_partitions: [],
    };
    client.post.mockResolvedValue({ data: offline });
    const file = new File(['config'], 'firewall.conf');
    const registered = await deviceService.registerDeviceFromConfigFile(file, 'client-1');
    const refreshed = await deviceService.refreshDeviceFromConfigFile('device-1', file);
    expect(registered.platform_type).toBe('VIRTUAL');
    expect(registered.initial_audits).toEqual(offline.initial_audits);
    expect(refreshed.previous_fortios_version).toBe('7.2.8');
    expect(refreshed.interfaces[0].role).toBe('WAN');
  });

  it('normalizes connectivity metadata without assuming an interface inventory was collected', async () => {
    client.post.mockResolvedValue({ data: {
      is_reachable: true, hardware_model: 'FG-VM', platform_type: 'virtual',
      has_disk: false, max_vdoms: 10, api_capabilities: response.api_capabilities,
    } });
    const result = await deviceService.testConnection({ host: '192.0.2.1', port: 443, api_token: 'token' });
    const existing = await deviceService.testExistingDeviceConnection('device-1');
    expect(result).toMatchObject({
      hardware_model: 'FG-VM', platform_type: 'VIRTUAL', has_disk: false, max_vdoms: 10,
      api_capabilities: { 'system/interface': true, 'log.disk/setting': false },
      interfaces: [],
    });
    expect(existing).toEqual(result);
  });

  it('normalizes discovered interfaces without inventing persistence IDs', async () => {
    client.post.mockResolvedValue({ data: {
      is_reachable: true, vdoms: ['root', 'SALES'],
      interfaces: [{ name: 'wan1', type: 'physical', role: 'wan', is_management: false, vdom: 'SALES' }],
    } });
    const result = await deviceService.testConnection({ host: '192.0.2.1', port: 443, api_token: 'token' });
    expect(result.vdoms).toEqual(['root', 'SALES']);
    expect(result.interfaces).toEqual([{
      name: 'wan1', type: 'PHYSICAL', role: 'WAN', is_management: false, vdom: 'SALES',
    }]);
    expect(result.interfaces?.[0]).not.toHaveProperty('id');
  });

  it('keeps legacy aliases working', async () => {
    client.post.mockResolvedValue({ data: response });
    client.patch.mockResolvedValue({ data: response });
    const registered = await deviceService.registerDevice({
      name: 'Firewall', host: '192.0.2.1', api_token: 'token',
    });
    const updated = await deviceService.updateCoordinates('device-1', { port: 8443 });
    expect(registered.platform_type).toBe('VIRTUAL');
    expect(updated.interfaces[0].role).toBe('WAN');
  });

  it('rejects unknown enum values instead of misrepresenting hardware', async () => {
    client.get.mockResolvedValue({ data: { ...response, platform_type: 'unknown' } });
    await expect(deviceService.getDeviceById('device-1')).rejects.toThrow('plataforma');
  });

  it('rejects malformed catalog capabilities', async () => {
    client.get.mockResolvedValue({ data: { ...response, api_capabilities: { broken: {} } } });
    await expect(deviceService.getDeviceById('device-1')).rejects.toThrow('Capacidad de API inválida');
  });
});
