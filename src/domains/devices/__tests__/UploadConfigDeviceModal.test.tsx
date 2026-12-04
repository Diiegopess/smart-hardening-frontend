import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../../core/api/apiClient';
import type { Client } from '../../clients/client.types';
import type { ConfigFileInspection, DeviceConfigRegistrationResponse } from '../device.types';
import { deviceService } from '../deviceService';
import { UploadConfigDeviceModal } from '../components/UploadConfigDeviceModal';

vi.mock('../../../core/api/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mockedClient = vi.mocked(apiClient);

const clients = [
  { id: 'client-1', name: 'ACME', is_active: true },
  { id: 'client-2', name: 'Globex', is_active: true },
] as unknown as Client[];

const registered = {
  id: 'device-offline',
  name: 'FGT-Branch',
  host: null,
  port: null,
  platform_type: 'HARDWARE',
  interfaces: [],
  fortios_version: '7.2',
  serial_number: 'FGT60F0000',
  has_vdom_enabled: true,
  is_active: true,
  registration_source: 'config_file',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  partitions: [],
  detected_model: 'FGT60F',
  detected_build: '7.2.8',
  detected_partitions: ['root', 'cliente-a'],
  initial_audits: [
    { report_id: 'r-1', profile_id: 'p-1', profile_name: 'CIS FortiGate 7.4', score: 72.5 },
    { report_id: 'r-2', profile_id: 'p-2', profile_name: 'Fortinet BP 7.4', score: 88 },
  ],
} as unknown as DeviceConfigRegistrationResponse;

const confFile = () => new File(['config system global\nend'], 'branch.conf', { type: 'text/plain' });

afterEach(cleanup);

describe('UploadConfigDeviceModal', () => {
  const onSubmit = vi.fn();
  const onClose = vi.fn();
  const onViewDevice = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderModal = (loading = false) =>
    render(
      <UploadConfigDeviceModal
        isOpen
        onClose={onClose}
        onSubmit={onSubmit}
        clients={clients}
        loading={loading}
        onViewDevice={onViewDevice}
      />,
    );

  it('rejects files that are not .conf', () => {
    renderModal();
    const invalid = new File(['x'], 'backup.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [invalid] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/Formato no válido/);
    expect(screen.getByRole('button', { name: 'Registrar dispositivo' })).toBeDisabled();
  });

  it('accepts a dropped .conf file and requires a client before submitting', () => {
    renderModal();
    fireEvent.drop(screen.getByTestId('config-dropzone'), {
      dataTransfer: { files: [confFile()] },
    });

    expect(screen.getByText('branch.conf')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar dispositivo' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Cliente propietario/), { target: { value: 'client-2' } });
    expect(screen.getByRole('button', { name: 'Registrar dispositivo' })).toBeEnabled();
  });

  it('submits file, client and name and shows the detected partitions', async () => {
    onSubmit.mockResolvedValue(registered);
    renderModal();
    const file = confFile();

    fireEvent.change(screen.getByLabelText(/Cliente propietario/), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: 'FGT-Branch' } });
    fireEvent.change(screen.getByLabelText(/Número de serie/), { target: { value: 'fgt60ftk22061709' } });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dispositivo' }));

    const success = await screen.findByTestId('config-registration-success');
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        file,
        client_id: 'client-1',
        name: 'FGT-Branch',
        serial_number: 'FGT60FTK22061709',
      }),
    );
    expect(success).toHaveTextContent('SN: FGT60F0000');
    expect(success).toHaveTextContent('FGT60F');
    expect(success).toHaveTextContent('root, cliente-a');
    const audits = screen.getByTestId('config-registration-audits');
    expect(audits).toHaveTextContent('CIS FortiGate 7.4');
    expect(audits).toHaveTextContent('72.5%');
    expect(audits).toHaveTextContent('Fortinet BP 7.4');
    expect(audits).toHaveTextContent('88.0%');

    fireEvent.click(screen.getByRole('button', { name: /Ver dispositivo/ }));
    expect(onViewDevice).toHaveBeenCalledWith(registered);
  });

  it('shows the backend error when the registration fails', async () => {
    onSubmit.mockRejectedValue(new Error('El archivo no contiene una configuración FortiOS válida.'));
    renderModal();

    fireEvent.change(screen.getByLabelText(/Cliente propietario/), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [confFile()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dispositivo' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ serial_number: null }));
    expect(await screen.findByRole('alert')).toHaveTextContent('configuración FortiOS válida');
    expect(screen.queryByTestId('config-registration-success')).not.toBeInTheDocument();
  });

  it('shows the analyzing state while uploading', () => {
    renderModal(true);
    expect(screen.getByRole('button', { name: /Analizando archivo/ })).toBeDisabled();
  });
});

describe('UploadConfigDeviceModal hybrid serial (inspection)', () => {
  const onSubmit = vi.fn();
  const onInspect = vi.fn();

  const inspection = (overrides: Partial<ConfigFileInspection> = {}): ConfigFileInspection => ({
    model: 'FGT60F',
    firmware_version: '7.2.8',
    build: '1639',
    hostname: 'branch-fw',
    serial_number: 'FGT60FTK2209A001',
    serial_detected: true,
    vdom_enabled: true,
    partition_names: ['root', 'LEGALES'],
    already_registered: false,
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderModal = () =>
    render(
      <UploadConfigDeviceModal
        isOpen
        onClose={vi.fn()}
        onSubmit={onSubmit}
        onInspect={onInspect}
        clients={clients}
      />,
    );

  const selectClientAndFile = (file = confFile()) => {
    fireEvent.change(screen.getByLabelText(/Cliente propietario/), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByTestId('config-file-input'), { target: { files: [file] } });
    return file;
  };

  it('hides the serial textbox when the parser detects it and submits without manual serial', async () => {
    onInspect.mockResolvedValue(inspection());
    onSubmit.mockResolvedValue(registered);
    renderModal();

    expect(screen.queryByLabelText(/Número de serie/)).not.toBeInTheDocument();
    const file = selectClientAndFile();

    expect(await screen.findByTestId('config-detected-serial')).toHaveTextContent(
      'Serial detectado: FGT60FTK2209A001',
    );
    expect(onInspect).toHaveBeenCalledWith(file);
    expect(screen.queryByLabelText(/Número de serie/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dispositivo' }));

    await screen.findByTestId('config-registration-success');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ file, serial_number: null }));
  });

  it('asks for the serial when the backup does not include it', async () => {
    onInspect.mockResolvedValue(inspection({ serial_number: null, serial_detected: false }));
    onSubmit.mockResolvedValue(registered);
    renderModal();
    selectClientAndFile();

    const serialInput = await screen.findByLabelText(/Número de serie \*/);
    const submit = screen.getByRole('button', { name: 'Registrar dispositivo' });
    expect(screen.queryByTestId('config-detected-serial')).not.toBeInTheDocument();
    expect(submit).toBeDisabled();

    fireEvent.change(serialInput, { target: { value: 'fgt60ftk2209z001' } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    await screen.findByTestId('config-registration-success');
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ serial_number: 'FGT60FTK2209Z001' }),
    );
  });

  it('blocks registration of an already registered serial and points to "Actualizar"', async () => {
    onInspect.mockResolvedValue(inspection({ already_registered: true }));
    renderModal();
    selectClientAndFile();

    expect(await screen.findByTestId('config-already-registered')).toHaveTextContent('Actualizar');
    expect(screen.getByRole('button', { name: 'Registrar dispositivo' })).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the inspection error and keeps submit disabled', async () => {
    onInspect.mockRejectedValue(new Error('El archivo no contiene una configuración FortiOS válida.'));
    renderModal();
    selectClientAndFile();

    expect(await screen.findByRole('alert')).toHaveTextContent('configuración FortiOS válida');
    expect(screen.getByRole('button', { name: 'Registrar dispositivo' })).toBeDisabled();
  });
});

describe('deviceService.registerDeviceFromConfigFile', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('sends the .conf as multipart FormData with the client id', async () => {
    mockedClient.post.mockResolvedValue({ data: registered });
    const file = confFile();

    const result = await deviceService.registerDeviceFromConfigFile(file, 'client-1', 'FGT-Branch');

    expect(result).toEqual(registered);
    const [url, body, config] = mockedClient.post.mock.calls[0];
    expect(url).toBe('/devices/from-config');
    const form = body as FormData;
    expect((form.get('file') as File).name).toBe('branch.conf');
    expect(form.get('client_id')).toBe('client-1');
    expect(form.get('name')).toBe('FGT-Branch');
    expect(config?.headers).toMatchObject({ 'Content-Type': 'multipart/form-data' });
  });

  it('omits the name and serial when not provided', async () => {
    mockedClient.post.mockResolvedValue({ data: registered });

    await deviceService.registerDeviceFromConfigFile(confFile(), 'client-1');

    const form = mockedClient.post.mock.calls[0][1] as FormData;
    expect(form.has('name')).toBe(false);
    expect(form.has('serial_number')).toBe(false);
  });

  it('sends the manual serial number normalized', async () => {
    mockedClient.post.mockResolvedValue({ data: registered });

    await deviceService.registerDeviceFromConfigFile(confFile(), 'client-1', null, ' fgt60ftk22061709 ');

    const form = mockedClient.post.mock.calls[0][1] as FormData;
    expect(form.get('serial_number')).toBe('FGT60FTK22061709');
  });
});
