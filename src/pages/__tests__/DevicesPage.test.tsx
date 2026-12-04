import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigFileInspection, DeviceResponse } from '../../domains/devices/device.types';
import type { AuditReport } from '../../domains/hardening/hardening.types';
import { hardeningService } from '../../domains/hardening/hardeningService';
import { DevicesPage } from '../DevicesPage';

const permissions = vi.hoisted(() => ({ granted: new Set<string>() }));

vi.mock('../../domains/auth/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (permission: string) => permissions.granted.has(permission),
    hasAnyRole: () => true,
  }),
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

const offlineDevice: DeviceResponse = {
  ...device,
  id: 'device-offline',
  name: 'FW_MIRAFLORES',
  host: null,
  port: null,
  registration_source: 'config_file',
  serial_number: 'FGT60FTK2209A001',
};

const pageMocks = vi.hoisted(() => ({
  registerDeviceFromConfig: vi.fn(),
  inspectConfigFile: vi.fn(),
  refreshDeviceFromConfig: vi.fn(),
}));

vi.mock('../../domains/devices/useDevices', () => ({
  useDevices: () => ({
    devices: [device, offlineDevice],
    supportedVersions: [],
    isLoading: false,
    error: null,
    isTesting: false,
    isUploadingConfig: false,
    configUploadError: null,
    createDevice: vi.fn(),
    updateDevice: vi.fn(),
    deleteDevice: vi.fn(),
    testConnection: vi.fn(),
    syncDevicePartitions: vi.fn(),
    registerDeviceFromConfig: pageMocks.registerDeviceFromConfig,
    inspectConfigFile: pageMocks.inspectConfigFile,
    refreshDeviceFromConfig: pageMocks.refreshDeviceFromConfig,
  }),
}));

vi.mock('../../domains/clients/useClients', () => ({
  useClients: () => ({ clients: [{ id: 'client-1', name: 'ACME', is_active: true }] }),
}));

vi.mock('../../domains/hardening/hardeningService', () => ({
  hardeningService: {
    getLatestDeviceSnapshot: vi.fn(),
    getRulesCatalog: vi.fn(() => Promise.resolve([])),
    getSystemProfileSnapshots: vi.fn(),
    refreshSystemProfileSnapshots: vi.fn(),
    exportReport: vi.fn(),
    saveReportBlob: vi.fn(),
    runDeviceAudit: vi.fn(),
    runPartitionAudit: vi.fn(),
    runFullDeviceAudit: vi.fn(),
  },
}));

const mockedService = vi.mocked(hardeningService);

const snapshot = {
  id: 'report-1',
  device_id: 'device-1',
  partition_id: null,
  execution_type: 'ASSIGNED_PROFILE',
  profile_name: 'CIS FortiGate',
  score: 80,
  total_passed: 1,
  total_partial: 0,
  total_failed: 1,
  total_not_applicable: 0,
  executed_at: '2026-10-26T12:00:00Z',
  findings: [
    {
      id: 'finding-1',
      rule_id: 'rule-1',
      rule_code: 'FG-ADMIN-01',
      rule_title: 'Timeout de sesión administrativa',
      scope: 'GLOBAL',
      status: 'FAILED',
      severity: 'HIGH',
      compliance_score: 0,
    },
  ],
} as unknown as AuditReport;

const inspection: ConfigFileInspection = {
  model: 'FGT60F',
  firmware_version: '7.4.3',
  build: '2573',
  hostname: 'miraflores',
  serial_number: 'FGT60FTK2209A001',
  serial_detected: true,
  vdom_enabled: false,
  partition_names: ['default'],
  already_registered: true,
};

const profilesWithSnapshot = (report: AuditReport | null) => [{
  profile_id: 'profile-cis',
  profile_name: 'CIS FortiGate',
  standard: 'CIS',
  snapshot: report,
}];

afterEach(cleanup);

describe('DevicesPage hardening snapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.granted = new Set(['hardening:read']);
  });

  it('replaces the devices table with the firewall info and its latest snapshot on click', async () => {
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(snapshot));
    render(<DevicesPage />);

    fireEvent.click(screen.getByTestId('device-row-device-1'));

    expect(screen.queryByTestId('device-row-device-1')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'FGT-Core' })).toBeInTheDocument();
    const updated = screen.getByText(/Última actualización:/);
    expect(screen.getByRole('heading', { name: 'FGT-Core' }).nextElementSibling).toBe(updated);
    expect(updated.querySelector('time')).toHaveAttribute('datetime', device.updated_at || device.created_at);
    expect(screen.getByText(/10\.0\.0\.1:443 · FortiOS v7\.2\.8/)).toBeInTheDocument();
    expect(screen.getByText('Multi-VDOM')).toHaveClass('font-bold');
    expect(screen.getByText(/Serial:/).nextElementSibling).toBe(screen.getByText('Multi-VDOM'));
    expect(screen.queryByText('Habilitado')).not.toBeInTheDocument();
    expect(screen.queryByText('Deshabilitado')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Administración de dispositivos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar Firewall' })).not.toBeInTheDocument();

    const summary = await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' });
    expect(screen.getByRole('region', { name: 'Detalle de FGT-Core' })).toContainElement(summary);
    expect(screen.queryByTestId('latest-snapshot-banner')).not.toBeInTheDocument();
    expect(screen.getAllByText(/FG-ADMIN-01|Timeout de sesión administrativa/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de exportación' }));
    expect(screen.getByRole('menuitem', { name: 'PDF' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'DOCX' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(mockedService.getSystemProfileSnapshots).toHaveBeenCalledWith('device-1');
    expect(mockedService.getLatestDeviceSnapshot).not.toHaveBeenCalled();
    expect(mockedService.runDeviceAudit).not.toHaveBeenCalled();
    expect(mockedService.runPartitionAudit).not.toHaveBeenCalled();
    expect(mockedService.runFullDeviceAudit).not.toHaveBeenCalled();
  });

  it('shows the empty state when the device has no saved audits and returns to the table', async () => {
    permissions.granted.add('vdoms:read');
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(null));
    render(<DevicesPage />);

    fireEvent.click(screen.getByTestId('device-row-device-1'));

    expect(await screen.findByTestId('no-snapshot-state')).toHaveTextContent(
      'Sin snapshot guardado para este perfil',
    );
    expect(screen.queryByText('Sin particiones registradas')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Particiones del dispositivo' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Volver a dispositivos/ }));
    await waitFor(() => expect(screen.getByTestId('device-row-device-1')).toBeInTheDocument());
    expect(screen.getByRole('region', { name: 'Administración de dispositivos' })).toBeInTheDocument();
  });

  it('does not open the snapshot without hardening:read permission', () => {
    permissions.granted = new Set();
    render(<DevicesPage />);

    fireEvent.click(screen.getByTestId('device-row-device-1'));

    expect(screen.getByTestId('device-row-device-1')).toBeInTheDocument();
    expect(mockedService.getLatestDeviceSnapshot).not.toHaveBeenCalled();
    expect(mockedService.getSystemProfileSnapshots).not.toHaveBeenCalled();
  });

  it('preserves JSON profile names and switches findings and export to the selected snapshot', async () => {
    mockedService.getSystemProfileSnapshots.mockResolvedValue([
      ...profilesWithSnapshot(snapshot),
      {
        profile_id: 'profile-bp',
        profile_name: 'Fortinet FortiOS Best Practices Benchmark',
        standard: 'FORTINET_BP',
        snapshot: { ...snapshot, id: 'report-bp', profile_name: 'Fortinet FortiOS Best Practices Benchmark', score: 42.75, findings: [] },
      },
      { profile_id: 'profile-cis-old', profile_name: 'CIS 7.0.x', standard: 'CIS', snapshot: null },
    ]);
    render(<DevicesPage />);
    fireEvent.click(screen.getByTestId('device-row-device-1'));

    const bp = await screen.findByRole('button', { name: /Fortinet FortiOS Best Practices Benchmark/ });
    expect(bp).toHaveTextContent('42,75%');
    expect(screen.getByRole('button', { name: /CIS FortiGate/ })).toHaveTextContent('80%');
    expect(screen.getByRole('button', { name: /CIS 7.0.x/ })).toHaveTextContent('Sin snapshot guardado');
    fireEvent.click(bp);
    expect(bp).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('FG-ADMIN-01')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de exportación' }));
    mockedService.exportReport.mockResolvedValue(new Blob());
    fireEvent.click(screen.getByRole('menuitem', { name: 'PDF' }));
    await waitFor(() => expect(mockedService.exportReport).toHaveBeenCalledWith('report-bp', 'pdf'));
    fireEvent.click(screen.getByRole('button', { name: /CIS 7.0.x/ }));
    expect(screen.getByTestId('no-snapshot-state')).toBeInTheDocument();
    expect(mockedService.runFullDeviceAudit).not.toHaveBeenCalled();
  });

  it('shows a fetch error, keeps device information visible and retries metrics', async () => {
    mockedService.getSystemProfileSnapshots.mockRejectedValueOnce(new Error('Fallo de red'));
    render(<DevicesPage />);
    fireEvent.click(screen.getByTestId('device-row-device-1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fallo de red');
    expect(screen.getByRole('heading', { name: 'FGT-Core' })).toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(snapshot));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' })).toBeInTheDocument();
  });

  it('reports when no system profiles are enabled without running an audit', async () => {
    mockedService.getSystemProfileSnapshots.mockResolvedValue([]);
    render(<DevicesPage />);
    fireEvent.click(screen.getByTestId('device-row-device-1'));
    expect(await screen.findByText('No hay perfiles del sistema habilitados.')).toBeInTheDocument();
    expect(mockedService.runFullDeviceAudit).not.toHaveBeenCalled();
  });
});

describe('DevicesPage offline .conf registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.granted = new Set(['devices:create', 'clients:read']);
    pageMocks.inspectConfigFile.mockResolvedValue({ ...inspection, already_registered: false });
  });

  it('opens the backup registration modal and submits the file with the selected client', async () => {
    pageMocks.registerDeviceFromConfig.mockResolvedValue({
      ...device,
      id: 'device-offline',
      name: 'FGT-Branch',
      host: null,
      port: null,
      registration_source: 'config_file',
      detected_model: 'FGT60F',
      detected_build: '7.2.8',
      detected_partitions: ['root', 'cliente-a'],
    });
    render(<DevicesPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Registrar vía Backup (.conf)' }));
    fireEvent.change(screen.getByLabelText(/Cliente propietario/), { target: { value: 'client-1' } });
    const file = new File(['config system global\nend'], 'branch.conf', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [file] } });
    await screen.findByTestId('config-detected-serial');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dispositivo' }));

    expect(await screen.findByTestId('config-registration-success')).toHaveTextContent('cliente-a');
    expect(pageMocks.inspectConfigFile).toHaveBeenCalledWith(file);
    expect(pageMocks.registerDeviceFromConfig).toHaveBeenCalledWith(
      expect.objectContaining({ file, client_id: 'client-1', serial_number: null }),
    );
  });

  it('hides the backup registration action without devices:create', () => {
    permissions.granted = new Set();
    render(<DevicesPage />);
    expect(screen.queryByRole('button', { name: 'Registrar vía Backup (.conf)' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar Firewall' })).not.toBeInTheDocument();
  });

  it('muestra solo las dos acciones de registro y abre el formulario online', () => {
    render(<DevicesPage />);
    expect(screen.queryByText('Infraestructura FortiGate')).not.toBeInTheDocument();
    expect(screen.queryByText(/Administración centralizada/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dispositivos' })).toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: 'Registrar vía Backup (.conf)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Firewall' }));
    expect(screen.getByRole('heading', { name: 'Registrar Firewall FortiGate' })).toBeInTheDocument();
  });
});

describe('DevicesPage vistas de dispositivos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.granted = new Set(['hardening:read']);
  });

  it('permite ver todos, solo online o solo .conf sin permiso de registro', () => {
    render(<DevicesPage />);
    const all = screen.getByRole('button', { name: 'Todos los dispositivos' });
    const online = screen.getByRole('button', { name: 'Dispositivos en línea' });
    const config = screen.getByRole('button', { name: 'Dispositivos fuera de línea' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('device-row-device-1')).toBeInTheDocument();
    expect(screen.getByTestId('device-row-device-offline')).toBeInTheDocument();

    fireEvent.click(online);
    expect(online).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('device-row-device-1')).toBeInTheDocument();
    expect(screen.queryByTestId('device-row-device-offline')).not.toBeInTheDocument();

    fireEvent.click(config);
    expect(config).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('device-row-device-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('device-row-device-offline')).toBeInTheDocument();

    fireEvent.click(all);
    expect(screen.getAllByRole('cell')).toHaveLength(12);
  });

  it('conserva la vista elegida al volver del snapshot', async () => {
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(null));
    render(<DevicesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Dispositivos fuera de línea' }));
    fireEvent.click(screen.getByTestId('device-row-device-offline'));
    await screen.findByTestId('no-snapshot-state');
    fireEvent.click(screen.getByRole('button', { name: /Volver a dispositivos/ }));
    expect(screen.getByRole('button', { name: 'Dispositivos fuera de línea' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('device-row-device-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('device-row-device-offline')).toBeInTheDocument();
  });
});

describe('DevicesPage live hardening refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.granted = new Set(['hardening:execute', 'hardening:read']);
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(snapshot));
  });

  it('refreshes live snapshots from the options menu, reports success and loads the new metrics', async () => {
    let finishRefresh: (audits: Awaited<ReturnType<typeof hardeningService.refreshSystemProfileSnapshots>>) => void = () => {};
    mockedService.refreshSystemProfileSnapshots.mockImplementationOnce(() =>
      new Promise((resolve) => { finishRefresh = resolve; }));
    render(<DevicesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Actualizar' }));
    expect(mockedService.refreshSystemProfileSnapshots).toHaveBeenCalledWith('device-1');
    expect(screen.getByText('Actualizando hardening...')).toBeInTheDocument();
    expect(screen.getByTestId('device-row-device-1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Más acciones de FGT-Core' })).toBeDisabled();
    fireEvent.click(screen.getByTestId('device-row-device-1'));
    fireEvent.keyDown(screen.getByTestId('device-row-device-1'), { key: 'Enter' });
    expect(screen.queryByRole('heading', { name: 'Resumen de Cumplimiento' })).not.toBeInTheDocument();
    expect(mockedService.getSystemProfileSnapshots).not.toHaveBeenCalled();
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot({ ...snapshot, score: 91 }));
    finishRefresh([{ report_id: 'new-report', profile_id: 'cis', profile_name: 'CIS', score: 91 }]);
    expect(await screen.findByText(/Hardening de FGT-Core actualizado: 1 perfil del sistema evaluado/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('device-row-device-1'));
    await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' });
    await waitFor(() => expect(mockedService.getSystemProfileSnapshots).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole('button', { name: /CIS FortiGate/ })).toHaveTextContent('91%'));
    expect(pageMocks.refreshDeviceFromConfig).not.toHaveBeenCalled();
  });

  it('shows execution errors and allows retry without a success message', async () => {
    mockedService.refreshSystemProfileSnapshots.mockRejectedValueOnce(new Error('Falló Fortinet BP'));
    render(<DevicesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Actualizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falló Fortinet BP');
    expect(screen.queryByText(/Hardening de FGT-Core actualizado/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    expect(screen.getByRole('menuitem', { name: 'Actualizar' })).toBeEnabled();
  });

  it('does not expose live refresh with only devices:update permission', () => {
    permissions.granted = new Set(['devices:update']);
    render(<DevicesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    expect(screen.queryByRole('menuitem', { name: 'Actualizar' })).not.toBeInTheDocument();
    expect(mockedService.refreshSystemProfileSnapshots).not.toHaveBeenCalled();
  });
});

describe('DevicesPage offline "Actualizar"', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.granted = new Set(['devices:update', 'hardening:read']);
    pageMocks.inspectConfigFile.mockResolvedValue(inspection);
    mockedService.getSystemProfileSnapshots.mockResolvedValue(profilesWithSnapshot(snapshot));
  });

  const uploadNewBackup = async () => {
    const file = new File(['config system global\nend'], 'miraflores.conf', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [file] } });
    await screen.findByTestId('config-detected-serial');
    fireEvent.click(screen.getByRole('button', { name: /Actualizar snapshot/ }));
    await screen.findByTestId('config-refresh-success');
    return file;
  };

  it('refreshes an offline device from the table and opens its new snapshot', async () => {
    pageMocks.refreshDeviceFromConfig.mockResolvedValue({
      ...offlineDevice,
      detected_model: 'FGT60F',
      detected_build: '2573',
      detected_partitions: ['root'],
      initial_audits: [],
      previous_fortios_version: '7.2.8',
      added_partitions: [],
      deactivated_partitions: [],
    });
    render(<DevicesPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FW_MIRAFLORES' }));
    expect(screen.getAllByRole('menuitem', { name: 'Actualizar' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Actualizar' }));
    expect(screen.getByRole('heading', { name: /Actualizar "FW_MIRAFLORES"/ })).toBeInTheDocument();

    const file = await uploadNewBackup();
    expect(pageMocks.refreshDeviceFromConfig).toHaveBeenCalledWith('device-offline', file, null);

    fireEvent.click(screen.getByRole('button', { name: 'Ver snapshot' }));
    expect(await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' })).toBeInTheDocument();
    expect(mockedService.getSystemProfileSnapshots).toHaveBeenCalledWith('device-offline');
  });

  it('offers "Actualizar" in the offline snapshot header and reloads the snapshot', async () => {
    pageMocks.refreshDeviceFromConfig.mockResolvedValue({
      ...offlineDevice,
      detected_model: 'FGT60F',
      detected_build: '2573',
      detected_partitions: ['root'],
      initial_audits: [],
      previous_fortios_version: '7.2.8',
      added_partitions: [],
      deactivated_partitions: [],
    });
    render(<DevicesPage />);

    fireEvent.click(screen.getByTestId('device-row-device-offline'));
    await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' });
    expect(mockedService.getSystemProfileSnapshots).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await uploadNewBackup();
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));

    await waitFor(() => expect(mockedService.getSystemProfileSnapshots).toHaveBeenCalledTimes(2));
  });

  it('does not offer "Actualizar" for live devices', async () => {
    render(<DevicesPage />);

    fireEvent.click(screen.getByTestId('device-row-device-1'));
    await screen.findByRole('heading', { name: 'Resumen de Cumplimiento' });

    expect(screen.queryByRole('button', { name: 'Actualizar' })).not.toBeInTheDocument();
  });
});
