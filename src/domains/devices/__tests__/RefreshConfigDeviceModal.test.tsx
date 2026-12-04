import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../../core/api/apiClient';
import type {
  ConfigFileInspection,
  DeviceConfigRefreshResponse,
  DeviceResponse,
} from '../device.types';
import { deviceService } from '../deviceService';
import { RefreshConfigDeviceModal } from '../components/RefreshConfigDeviceModal';

vi.mock('../../../core/api/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mockedClient = vi.mocked(apiClient);

const offlineDevice = (overrides: Partial<DeviceResponse> = {}): DeviceResponse => ({
  id: 'device-offline',
  name: 'FW_MIRAFLORES',
  host: null,
  port: null,
  platform_type: 'HARDWARE',
  interfaces: [],
  registration_source: 'config_file',
  fortios_version: '7.2.8',
  serial_number: 'FGT60FTK2209A001',
  has_vdom_enabled: true,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  partitions: [],
  ...overrides,
});

const inspection = (overrides: Partial<ConfigFileInspection> = {}): ConfigFileInspection => ({
  model: 'FGT60F',
  firmware_version: '7.4.3',
  build: '2573',
  hostname: 'miraflores',
  serial_number: 'FGT60FTK2209A001',
  serial_detected: true,
  vdom_enabled: true,
  partition_names: ['root', 'FINANZAS'],
  already_registered: true,
  ...overrides,
});

const refreshed = {
  ...offlineDevice({ fortios_version: '7.4.3' }),
  detected_model: 'FGT60F',
  detected_build: '2573',
  detected_partitions: ['root', 'FINANZAS'],
  initial_audits: [
    { report_id: 'r-9', profile_id: 'p-1', profile_name: 'CIS FortiGate 7.4', score: 81.5 },
  ],
  previous_fortios_version: '7.2.8',
  added_partitions: ['FINANZAS'],
  deactivated_partitions: ['LEGALES'],
} as DeviceConfigRefreshResponse;

const confFile = () => new File(['config system global\nend'], 'miraflores.conf', { type: 'text/plain' });

afterEach(cleanup);

describe('RefreshConfigDeviceModal', () => {
  const onSubmit = vi.fn();
  const onInspect = vi.fn();
  const onViewDevice = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderModal = (device = offlineDevice()) =>
    render(
      <RefreshConfigDeviceModal
        isOpen
        device={device}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        onInspect={onInspect}
        onViewDevice={onViewDevice}
      />,
    );

  const chooseFile = (file = confFile()) => {
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [file] } });
    return file;
  };

  it('uploads a backup of the same device and shows the new snapshot summary', async () => {
    onInspect.mockResolvedValue(inspection());
    onSubmit.mockResolvedValue(refreshed);
    renderModal();
    const submit = screen.getByRole('button', { name: /Actualizar snapshot/ });
    expect(submit).toBeDisabled();

    const file = chooseFile();
    await screen.findByTestId('config-detected-serial');
    expect(screen.queryByLabelText(/Número de serie/)).not.toBeInTheDocument();
    fireEvent.click(submit);

    const success = await screen.findByTestId('config-refresh-success');
    expect(onSubmit).toHaveBeenCalledWith('device-offline', file, null);
    expect(screen.getByTestId('config-refresh-version')).toHaveTextContent('FortiOS v7.2.8');
    expect(screen.getByTestId('config-refresh-version')).toHaveTextContent('v7.4.3');
    expect(screen.getByTestId('config-refresh-added')).toHaveTextContent('FINANZAS');
    expect(screen.getByTestId('config-refresh-deactivated')).toHaveTextContent('LEGALES');
    expect(success).toHaveTextContent('81.5%');

    fireEvent.click(screen.getByRole('button', { name: 'Ver snapshot' }));
    expect(onViewDevice).toHaveBeenCalledWith(refreshed);
  });

  it('blocks a backup that belongs to another firewall', async () => {
    onInspect.mockResolvedValue(inspection({ serial_number: 'FGT60FTK2209A999' }));
    renderModal();
    chooseFile();

    expect(await screen.findByTestId('config-serial-mismatch')).toHaveTextContent('FGT60FTK2209A999');
    expect(screen.getByRole('button', { name: /Actualizar snapshot/ })).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not ask for a serial when the device already has one and the backup lacks it', async () => {
    onInspect.mockResolvedValue(inspection({ serial_number: null, serial_detected: false }));
    onSubmit.mockResolvedValue(refreshed);
    renderModal();
    const file = chooseFile();

    await screen.findByTestId('config-inspection');
    expect(screen.queryByLabelText(/Número de serie/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Actualizar snapshot/ }));

    await screen.findByTestId('config-refresh-success');
    expect(onSubmit).toHaveBeenCalledWith('device-offline', file, null);
  });

  it('asks for the serial of a legacy device when the backup does not include it', async () => {
    onInspect.mockResolvedValue(inspection({ serial_number: null, serial_detected: false }));
    onSubmit.mockResolvedValue(refreshed);
    renderModal(offlineDevice({ serial_number: null }));
    const file = chooseFile();

    const serialInput = await screen.findByLabelText(/Número de serie \*/);
    const submit = screen.getByRole('button', { name: /Actualizar snapshot/ });
    expect(submit).toBeDisabled();
    fireEvent.change(serialInput, { target: { value: 'fgt60ftk2209e001' } });
    fireEvent.click(submit);

    await screen.findByTestId('config-refresh-success');
    expect(onSubmit).toHaveBeenCalledWith('device-offline', file, 'FGT60FTK2209E001');
  });

  it('shows the backend error when the refresh fails', async () => {
    onInspect.mockResolvedValue(inspection());
    onSubmit.mockRejectedValue(new Error('No se puede actualizar un dispositivo inactivo.'));
    renderModal();
    chooseFile();
    await screen.findByTestId('config-inspection');

    fireEvent.click(screen.getByRole('button', { name: /Actualizar snapshot/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('dispositivo inactivo');
    expect(screen.queryByTestId('config-refresh-success')).not.toBeInTheDocument();
  });
});

describe('deviceService config inspection and refresh', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('inspects the .conf as multipart without persisting', async () => {
    mockedClient.post.mockResolvedValue({ data: inspection() });

    const result = await deviceService.inspectConfigFile(confFile());

    expect(result.serial_number).toBe('FGT60FTK2209A001');
    const [url, body] = mockedClient.post.mock.calls[0];
    expect(url).toBe('/devices/from-config/inspect');
    expect(((body as FormData).get('file') as File).name).toBe('miraflores.conf');
  });

  it('posts the new backup to the device refresh endpoint with the optional serial', async () => {
    mockedClient.post.mockResolvedValue({ data: refreshed });

    await deviceService.refreshDeviceFromConfigFile('device-offline', confFile());
    await deviceService.refreshDeviceFromConfigFile('device-offline', confFile(), ' fgt60ftk2209e001 ');

    const [url, firstBody, config] = mockedClient.post.mock.calls[0];
    expect(url).toBe('/devices/device-offline/refresh-config');
    expect((firstBody as FormData).has('serial_number')).toBe(false);
    expect(config?.headers).toMatchObject({ 'Content-Type': 'multipart/form-data' });
    const secondBody = mockedClient.post.mock.calls[1][1] as FormData;
    expect(secondBody.get('serial_number')).toBe('FGT60FTK2209E001');
  });
});
