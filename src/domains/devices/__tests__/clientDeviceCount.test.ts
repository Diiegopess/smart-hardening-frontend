import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceService } from '../deviceService';
import type { DeviceResponse } from '../device.types';

afterEach(() => vi.restoreAllMocks());
describe('getClientDeviceCount', () => {
  it('cuenta todas las paginas, no solo los primeros cien equipos', async () => {
    const device = { id: 'device' } as DeviceResponse;
    const getDevices = vi.spyOn(deviceService, 'getDevices')
      .mockResolvedValueOnce(Array.from({ length: 100 }, () => device))
      .mockResolvedValueOnce([device, device, device, device]);
    expect(await deviceService.getClientDeviceCount('client-1')).toBe(104);
    expect(getDevices).toHaveBeenNthCalledWith(1, 0, 100, 'client-1');
    expect(getDevices).toHaveBeenNthCalledWith(2, 100, 100, 'client-1');
  });
  it('devuelve cero para un listado vacio y propaga errores de red', async () => {
    const getDevices = vi.spyOn(deviceService, 'getDevices').mockResolvedValueOnce([]);
    expect(await deviceService.getClientDeviceCount('client-1')).toBe(0);
    getDevices.mockRejectedValueOnce(new Error('Error de red'));
    await expect(deviceService.getClientDeviceCount('client-1')).rejects.toThrow('Error de red');
  });
});
