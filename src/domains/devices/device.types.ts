export type PartitionKind = 'vdom' | 'adom' | 'system' | 'default';
export type DeviceType = 'fortigate' | 'fortianalyzer' | 'fortiauthenticator';
export type FortiOSVersion = '6.4' | '7.0' | '7.2' | '7.4';
export type PlatformType = 'HARDWARE' | 'VIRTUAL';
export type InterfaceType = 'PHYSICAL' | 'HARD_SWITCH' | 'AGGREGATE';
export type InterfaceRole = 'WAN' | 'LAN' | 'DMZ' | 'UNDEFINED';

export interface DeviceInterface {
  id: string;
  device_id: string;
  partition_id?: string | null;
  name: string;
  type: InterfaceType;
  role: InterfaceRole;
  is_management: boolean;
  last_synced_at: string;
  created_at: string;
}

export type DiscoveredDeviceInterface = Pick<DeviceInterface,
  'name' | 'type' | 'role' | 'is_management'> & { vdom?: string | null };

export interface DevicePartition {
  id: string;
  device_id: string;
  client_id: string | null;
  name: string;
  kind: PartitionKind;
  is_root: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DevicePartitionCreateRequest {
  device_id: string;
  client_id?: string | null;
  name: string;
  kind?: PartitionKind;
  is_root?: boolean;
  is_active?: boolean;
}

export interface DevicePartitionSyncResult {
  device_id: string;
  kind: PartitionKind;
  total_found: number;
  created: number;
  unchanged: number;
}

export type DeviceRegistrationSource = 'api' | 'config_file';

/** Public DeviceResponse omits device_type and all stored credential material. */
export interface DeviceResponse {
  id: string;
  name: string;
  /** Null para dispositivos registrados desde archivo .conf (offline). */
  host: string | null;
  port: number | null;
  registration_source?: DeviceRegistrationSource;
  platform_type: PlatformType;
  hardware_model?: string | null;
  has_disk?: boolean | null;
  max_vdoms?: number | null;
  api_capabilities?: Record<string, boolean> | null;
  fortios_version: string;
  serial_number: string | null;
  has_vdom_enabled: boolean;
  is_active: boolean;
  active_operation?: string | null;
  is_live_audit_running?: boolean;
  created_at: string;
  updated_at: string;
  partitions: DevicePartition[];
  interfaces: DeviceInterface[];
}

export type Device = DeviceResponse;

/** Payload de registro offline: el archivo se envía como multipart/form-data. */
export interface RegisterDeviceFromConfigPayload {
  file: File;
  client_id: string;
  /** Si se omite, el backend usa el hostname detectado en el archivo. */
  name?: string | null;
  /**
   * Serial del equipo: único control de duplicados. Solo es necesario si el backup no lo
   * incluye (encabezado, `set alias`/`set hostname` o nombre del archivo).
   */
  serial_number?: string | null;
}

export interface InitialConfigAudit {
  report_id: string;
  profile_id: string;
  profile_name: string;
  score: number;
}

export interface DeviceConfigRegistrationResponse extends DeviceResponse {
  detected_model: string | null;
  detected_build: string | null;
  detected_partitions: string[];
  /** Snapshots generated automatically with the enabled system profiles. */
  initial_audits?: InitialConfigAudit[];
}

/** Preview of a .conf backup before registering/refreshing it (persists nothing). */
export interface ConfigFileInspection {
  model: string;
  firmware_version: string;
  build: string | null;
  hostname: string | null;
  serial_number: string | null;
  serial_detected: boolean;
  vdom_enabled: boolean;
  partition_names: string[];
  /** True when a device with the detected serial already exists (use "Actualizar"). */
  already_registered: boolean;
}

/** Result of refreshing an offline device with a newer backup (new snapshot). */
export interface DeviceConfigRefreshResponse extends DeviceConfigRegistrationResponse {
  previous_fortios_version: string;
  added_partitions: string[];
  deactivated_partitions: string[];
}

/** Secret-bearing request DTO; api_token must never be returned by the API. */
export interface DeviceCreateRequest {
  name: string;
  host: string;
  port?: number;
  fortios_version?: string;
  api_token: string;
  has_vdom_enabled?: boolean;
  partition_kind?: PartitionKind | null;
  partition_name?: string | null;
  client_id?: string | null;
  is_active?: boolean;
  platform_type?: PlatformType;
}

export interface DeviceUpdateRequest {
  name?: string | null;
  host?: string | null;
  port?: number | null;
  api_token?: string | null;
  fortios_version?: string | null;
  has_vdom_enabled?: boolean | null;
  is_active?: boolean | null;
  client_id?: string | null;
}

export interface TestConnectionRequest {
  host: string;
  port: number;
  api_token: string;
}

export interface ConnectivityCheckResult {
  is_reachable: boolean;
  status_code: number | null;
  detected_device_type: string | null;
  serial_number: string | null;
  detected_version: string | null;
  vdom_mode: string | null;
  latency_ms: number | null;
  error_message: string | null;
  platform_type?: PlatformType | null;
  hardware_model?: string | null;
  has_disk?: boolean | null;
  max_vdoms?: number | null;
  api_capabilities?: Record<string, boolean> | null;
  vdoms?: string[];
  interfaces?: (DiscoveredDeviceInterface | DeviceInterface)[];
}

export interface FortiOSVersionOption {
  label: string;
  value: string;
}
