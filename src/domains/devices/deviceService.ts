import apiClient from '../../core/api/apiClient';
import type {
  ConfigFileInspection,
  ConnectivityCheckResult,
  DeviceCreateRequest,
  DeviceConfigRefreshResponse,
  DeviceConfigRegistrationResponse,
  DeviceResponse,
  DeviceUpdateRequest,
  FortiOSVersionOption,
  TestConnectionRequest,
  DevicePartition,
  DevicePartitionSyncResult,
  PartitionKind,
  PlatformType,
  InterfaceType,
  InterfaceRole,
  DeviceInterface,
  DiscoveredDeviceInterface,
} from './device.types';

type ApiCapabilities = Record<string, boolean | {
  endpoint: string;
  params?: Record<string, unknown>;
  scope_context?: string;
}>;

type ApiInterface<T> = Omit<T, 'type' | 'role'> & {
  type: InterfaceType | Lowercase<InterfaceType>;
  role: InterfaceRole | Lowercase<InterfaceRole>;
};
type ApiDeviceInterface = ApiInterface<DeviceInterface>;

type ApiDeviceResponse = Omit<DeviceResponse, 'platform_type' | 'interfaces' | 'api_capabilities'> & {
  platform_type: PlatformType | Lowercase<PlatformType>;
  interfaces?: ApiDeviceInterface[] | null;
  api_capabilities?: ApiCapabilities | null;
};

type ApiConfigRegistrationResponse = ApiDeviceResponse &
  Omit<DeviceConfigRegistrationResponse, keyof DeviceResponse>;
type ApiConfigRefreshResponse = ApiDeviceResponse &
  Omit<DeviceConfigRefreshResponse, keyof DeviceResponse>;

type ApiConnectivityResult = Omit<ConnectivityCheckResult, 'platform_type' | 'interfaces' | 'api_capabilities'> & {
  platform_type?: PlatformType | Lowercase<PlatformType> | null;
  interfaces?: ApiInterface<DiscoveredDeviceInterface>[] | null;
  api_capabilities?: ApiCapabilities | null;
};

function normalizeEnum<T extends string>(value: string, values: readonly T[], field: string): T {
  const normalized = values.find((candidate) => candidate === value.toUpperCase());
  if (!normalized) throw new Error(`Valor no reconocido para ${field}: ${value}`);
  return normalized;
}

function normalizeInterfaces<T extends { type: string; role: string }>(interfaces?: T[] | null) {
  return (interfaces ?? []).map((entry) => ({
    ...entry,
    type: normalizeEnum<InterfaceType>(entry.type, ['PHYSICAL', 'HARD_SWITCH', 'AGGREGATE'], 'tipo de interfaz'),
    role: normalizeEnum<InterfaceRole>(entry.role, ['WAN', 'LAN', 'DMZ', 'UNDEFINED'], 'rol de interfaz'),
  }));
}

function normalizeCapabilities(capabilities?: ApiCapabilities | null): Record<string, boolean> | null | undefined {
  if (capabilities == null) return capabilities;
  return Object.fromEntries(Object.entries(capabilities).map(([entity, capability]) => {
    if (typeof capability === 'boolean') return [entity, capability];
    if (!capability || typeof capability.endpoint !== 'string' || !capability.endpoint.trim()) {
      throw new Error(`Capacidad de API inválida para el recurso ${entity}`);
    }
    return [entity, true];
  }));
}

function normalizeDevice<T extends ApiDeviceResponse>(
  device: T,
): Omit<T, 'platform_type' | 'interfaces' | 'api_capabilities'> & DeviceResponse {
  return {
    ...device,
    platform_type: normalizeEnum<PlatformType>(device.platform_type, ['HARDWARE', 'VIRTUAL'], 'plataforma'),
    api_capabilities: normalizeCapabilities(device.api_capabilities),
    interfaces: normalizeInterfaces(device.interfaces),
  };
}

function normalizeConnectivity(result: ApiConnectivityResult): ConnectivityCheckResult {
  return {
    ...result,
    platform_type: result.platform_type == null
      ? result.platform_type
      : normalizeEnum<PlatformType>(result.platform_type, ['HARDWARE', 'VIRTUAL'], 'plataforma'),
    api_capabilities: normalizeCapabilities(result.api_capabilities),
    interfaces: normalizeInterfaces(result.interfaces),
    vdoms: result.vdoms ?? [],
  };
}

export const deviceService = {
  async getAllDevices(clientId?: string): Promise<DeviceResponse[]> {
    const pageSize = 100;
    const devices: DeviceResponse[] = [];

    while (true) {
      const page = await deviceService.getDevices(devices.length, pageSize, clientId);
      devices.push(...page);
      if (page.length < pageSize) return devices;
    }
  },

  async getClientDeviceCount(clientId: string): Promise<number> {
    const pageSize = 100;
    let count = 0;
    while (true) {
      const devices = await deviceService.getDevices(count, pageSize, clientId);
      count += devices.length;
      if (devices.length < pageSize) return count;
    }
  },

  async getDevices(skip = 0, limit = 50, clientId?: string): Promise<DeviceResponse[]> {
    const params: Record<string, unknown> = { skip, limit };
    if (clientId) {
      params.client_id = clientId;
    }
    const response = await apiClient.get<ApiDeviceResponse[]>('/devices', { params });
    return response.data.map(normalizeDevice);
  },

  async getDeviceById(id: string): Promise<DeviceResponse> {
    const response = await apiClient.get<ApiDeviceResponse>(`/devices/${id}`);
    return normalizeDevice(response.data);
  },

  async getSupportedVersions(): Promise<FortiOSVersionOption[]> {
    const response = await apiClient.get<FortiOSVersionOption[]>('/devices/supported-versions');
    return response.data;
  },

  async createDevice(payload: DeviceCreateRequest): Promise<DeviceResponse> {
    // El backend espera los valores del enum en minúsculas.
    const body = payload.platform_type
      ? { ...payload, platform_type: payload.platform_type.toLowerCase() }
      : payload;
    const response = await apiClient.post<ApiDeviceResponse>('/devices', body);
    return normalizeDevice(response.data);
  },

  /** Registra un dispositivo offline (sin host/token) a partir de su backup FortiOS. */
  async registerDeviceFromConfigFile(
    file: File,
    clientId: string,
    name?: string | null,
    serialNumber?: string | null
  ): Promise<DeviceConfigRegistrationResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('client_id', clientId);
    if (name?.trim()) {
      formData.append('name', name.trim());
    }
    if (serialNumber?.trim()) {
      formData.append('serial_number', serialNumber.trim().toUpperCase());
    }
    const response = await apiClient.post<ApiConfigRegistrationResponse>(
      '/devices/from-config',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return normalizeDevice(response.data);
  },

  /** Analiza un backup sin persistir nada: detecta serial, versión y VDOMs. */
  async inspectConfigFile(file: File): Promise<ConfigFileInspection> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    const response = await apiClient.post<ConfigFileInspection>(
      '/devices/from-config/inspect',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
  },

  /** Actualiza un dispositivo offline con un backup más reciente y toma un nuevo snapshot. */
  async refreshDeviceFromConfigFile(
    deviceId: string,
    file: File,
    serialNumber?: string | null
  ): Promise<DeviceConfigRefreshResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    if (serialNumber?.trim()) {
      formData.append('serial_number', serialNumber.trim().toUpperCase());
    }
    const response = await apiClient.post<ApiConfigRefreshResponse>(
      `/devices/${deviceId}/refresh-config`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return normalizeDevice(response.data);
  },

  async updateDevice(id: string, payload: DeviceUpdateRequest): Promise<DeviceResponse> {
    const response = await apiClient.patch<ApiDeviceResponse>(`/devices/${id}`, payload);
    return normalizeDevice(response.data);
  },

  async deleteDevice(id: string): Promise<void> {
    await apiClient.delete(`/devices/${id}`);
  },

  async testConnection(payload: TestConnectionRequest): Promise<ConnectivityCheckResult> {
    const response = await apiClient.post<ApiConnectivityResult>(
      '/devices/test-connection',
      payload
    );
    return normalizeConnectivity(response.data);
  },

  async testExistingDeviceConnection(id: string): Promise<ConnectivityCheckResult> {
    const response = await apiClient.post<ApiConnectivityResult>(
      `/devices/${id}/test-connection`
    );
    return normalizeConnectivity(response.data);
  },

  async getDevicePartitions(
    deviceId: string,
    kind?: PartitionKind
  ): Promise<DevicePartition[]> {
    const response = await apiClient.get<DevicePartition[]>(
      `/devices/${deviceId}/partitions`,
      { params: kind ? { kind } : undefined }
    );
    return response.data;
  },

  async syncDevicePartitions(
    deviceId: string,
    kind: PartitionKind = 'vdom'
  ): Promise<DevicePartitionSyncResult> {
    const response = await apiClient.post<DevicePartitionSyncResult>(
      `/devices/${deviceId}/partitions/sync`,
      null,
      { params: { kind } }
    );
    return response.data;
  },

  async testConnectivity(
    ip: string,
    port: number,
    token: string
  ): Promise<ConnectivityCheckResult> {
    return this.testConnection({ host: ip, port, api_token: token });
  },

  async registerDevice(payload: DeviceCreateRequest): Promise<DeviceResponse> {
    return this.createDevice(payload);
  },

  async syncVDOMs(deviceId: string): Promise<DevicePartitionSyncResult> {
    return this.syncDevicePartitions(deviceId, 'vdom');
  },

  async updateCoordinates(
    deviceId: string,
    coordinates: Pick<DeviceUpdateRequest, 'host' | 'port' | 'api_token'>
  ): Promise<DeviceResponse> {
    return this.updateDevice(deviceId, coordinates);
  },
};