import { useState, useCallback, useEffect } from 'react';
import { deviceService } from './deviceService';
import type {
  ConfigFileInspection,
  ConnectivityCheckResult,
  DeviceCreateRequest,
  DeviceConfigRefreshResponse,
  DeviceConfigRegistrationResponse,
  DeviceResponse,
  DeviceUpdateRequest,
  FortiOSVersionOption,
  RegisterDeviceFromConfigPayload,
  TestConnectionRequest,
  DevicePartition,
} from './device.types';
import { parseApiError } from '../../shared/utils/errorHandler';
import { useAuth } from '../auth/AuthContext';

export function useDevices(initialClientId?: string, enabled = true) {
  const { user } = useAuth();
  const canManageAllDevices = user?.permissions.some((permission) =>
    ['devices:create', 'devices:update', 'devices:delete'].includes(permission)
  );
  const [devices, setDevices] = useState<DeviceResponse[]>([]);
  const [supportedVersions, setSupportedVersions] = useState<FortiOSVersionOption[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<ConnectivityCheckResult | null>(null);

  const [activePartitions, setActivePartitions] = useState<DevicePartition[]>([]);
  const [isSyncingPartitions, setIsSyncingPartitions] = useState<boolean>(false);
  const [isUploadingConfig, setIsUploadingConfig] = useState<boolean>(false);
  const [configUploadError, setConfigUploadError] = useState<string | null>(null);

  const fetchDevices = useCallback(async (background = false) => {
    if (!background) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const permittedClientId =
        initialClientId ??
        (user?.is_superuser || canManageAllDevices
          ? undefined
          : user?.assigned_client_ids.length === 1
          ? user.assigned_client_ids[0]
          : undefined);
      const data = await deviceService.getAllDevices(permittedClientId);
      setDevices(data);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      if (!background) setIsLoading(false);
    }
  }, [canManageAllDevices, initialClientId, user]);

  const fetchSupportedVersions = useCallback(async () => {
    try {
      const versions = await deviceService.getSupportedVersions();
      setSupportedVersions(versions);
    } catch {
      setSupportedVersions([
        { label: 'FortiOS v7.4.x', value: '7.4' },
        { label: 'FortiOS v7.2.x', value: '7.2' },
        { label: 'FortiOS v7.0.x', value: '7.0' },
        { label: 'FortiOS v6.4.x', value: '6.4' },
        { label: 'Entorno Mock / Pruebas', value: 'mock' },
      ]);
    }
  }, []);

  const createDevice = async (payload: DeviceCreateRequest) => {
    setIsLoading(true);
    setError(null);
    try {
      const newDevice = await deviceService.createDevice(payload);
      setDevices((prev) => [newDevice, ...prev]);
      return newDevice;
    } catch (err) {
      const msg = parseApiError(err).message;
      setError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsLoading(false);
    }
  };

  const updateDevice = async (id: string, payload: DeviceUpdateRequest) => {
    setIsLoading(true);
    setError(null);
    try {
      const updated = await deviceService.updateDevice(id, payload);
      setDevices((prev) => prev.map((d) => (d.id === id ? updated : d)));
      return updated;
    } catch (err) {
      const msg = parseApiError(err).message;
      setError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsLoading(false);
    }
  };

  const deleteDevice = async (id: string) => {
    setIsLoading(true);
    setError(null);
    try {
      await deviceService.deleteDevice(id);
      setDevices((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      const msg = parseApiError(err).message;
      setError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsLoading(false);
    }
  };

  const registerDeviceFromConfig = async ({
    file,
    client_id,
    name,
    serial_number,
  }: RegisterDeviceFromConfigPayload): Promise<DeviceConfigRegistrationResponse> => {
    setIsUploadingConfig(true);
    setConfigUploadError(null);
    try {
      const registered = await deviceService.registerDeviceFromConfigFile(
        file,
        client_id,
        name,
        serial_number
      );
      // Se recarga la lista para reflejar el filtrado por cliente vigente.
      await fetchDevices();
      return registered;
    } catch (err) {
      const msg = parseApiError(err).message;
      setConfigUploadError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsUploadingConfig(false);
    }
  };

  const inspectConfigFile = useCallback(async (file: File): Promise<ConfigFileInspection> => {
    try {
      return await deviceService.inspectConfigFile(file);
    } catch (err) {
      throw new Error(parseApiError(err).message, { cause: err });
    }
  }, []);

  const refreshDeviceFromConfig = async (
    deviceId: string,
    file: File,
    serialNumber?: string | null
  ): Promise<DeviceConfigRefreshResponse> => {
    setIsUploadingConfig(true);
    setConfigUploadError(null);
    try {
      const refreshed = await deviceService.refreshDeviceFromConfigFile(deviceId, file, serialNumber);
      await fetchDevices();
      return refreshed;
    } catch (err) {
      const msg = parseApiError(err).message;
      setConfigUploadError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsUploadingConfig(false);
    }
  };

  const testConnection = async (payload: TestConnectionRequest) => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await deviceService.testConnection(payload);
      setTestResult(result);
      return result;
    } catch (err) {
      const fallbackResult: ConnectivityCheckResult = {
        is_reachable: false,
        status_code: null,
        detected_device_type: null,
        serial_number: null,
        detected_version: null,
        vdom_mode: null,
        latency_ms: null,
        error_message: parseApiError(err).message,
      };
      setTestResult(fallbackResult);
      return fallbackResult;
    } finally {
      setIsTesting(false);
    }
  };

  const fetchDevicePartitions = async (deviceId: string): Promise<DevicePartition[]> => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await deviceService.getDevicePartitions(deviceId);
      setActivePartitions(list);
      return list;
    } catch (err) {
      const msg = parseApiError(err).message;
      setError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsLoading(false);
    }
  };

  const syncDevicePartitions = async (deviceId: string): Promise<DevicePartition[]> => {
    setIsSyncingPartitions(true);
    setError(null);
    try {
      await deviceService.syncDevicePartitions(deviceId);
      const list = await deviceService.getDevicePartitions(deviceId);
      setActivePartitions(list);
      return list;
    } catch (err) {
      const msg = parseApiError(err).message;
      setError(msg);
      throw new Error(msg, { cause: err });
    } finally {
      setIsSyncingPartitions(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => {
      if (enabled) fetchDevices();
      fetchSupportedVersions();
    });
  }, [enabled, fetchDevices, fetchSupportedVersions]);

  useEffect(() => {
    if (!enabled) return undefined;
    const intervalId = window.setInterval(() => {
      void fetchDevices(true);
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [enabled, fetchDevices]);

  return {
    devices,
    supportedVersions,
    isLoading,
    error,
    isTesting,
    testResult,
    activePartitions,
    isSyncingPartitions,
    isUploadingConfig,
    configUploadError,
    setTestResult,
    fetchDevices,
    fetchSupportedVersions,
    createDevice,
    registerDeviceFromConfig,
    inspectConfigFile,
    refreshDeviceFromConfig,
    updateDevice,
    deleteDevice,
    testConnection,
    fetchDevicePartitions,
    syncDevicePartitions,
  };
}