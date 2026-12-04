import type { DeviceResponse } from './device.types';

type DeviceSourceFields = Pick<DeviceResponse, 'host' | 'registration_source'>;

/** Dispositivo registrado desde un backup .conf: no admite operaciones en vivo. */
export function isConfigFileDevice(device: DeviceSourceFields): boolean {
  return device.registration_source === 'config_file' || !device.host;
}

export function formatDeviceEndpoint(
  device: Pick<DeviceResponse, 'host' | 'port' | 'registration_source'>,
): string {
  if (isConfigFileDevice(device)) {
    return 'Offline (.conf)';
  }
  return `${device.host}:${device.port ?? 443}`;
}

export const CONFIG_FILE_EXTENSIONS = ['.conf'];

export function isConfigFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return CONFIG_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}
