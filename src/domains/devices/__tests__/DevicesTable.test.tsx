import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DeviceResponse } from '../device.types';
import { DevicesTable } from '../components/DevicesTable';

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

afterEach(cleanup);

describe('DevicesTable presentation', () => {
  it('muestra habilitado y deshabilitado sin cambiar las acciones de estado', () => {
    const onToggleStatus = vi.fn();
    const disabledDevice = { ...device, id: 'disabled-device', is_active: false };
    render(<DevicesTable devices={[device, disabledDevice]} onToggleStatus={onToggleStatus} />);
    expect(screen.getByText('Habilitado')).toHaveClass('uppercase', 'font-bold', 'text-foreground');
    expect(screen.getByText('Deshabilitado')).toHaveClass('text-amber-700', 'uppercase', 'font-bold');
    for (const status of ['Habilitado', 'Deshabilitado']) {
      expect(screen.getByText(status)).not.toHaveClass('border', 'rounded-full', 'bg-muted', 'bg-amber-100');
    }
    fireEvent.click(screen.getAllByRole('button', { name: `Más acciones de ${device.name}` })[0]);
    expect(screen.getByRole('menuitem', { name: 'Deshabilitar' })).toHaveClass('text-amber-700');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Deshabilitar' }));
    expect(onToggleStatus).toHaveBeenLastCalledWith(device);
    fireEvent.click(screen.getAllByRole('button', { name: `Más acciones de ${device.name}` })[1]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Habilitar' }));
    expect(onToggleStatus).toHaveBeenLastCalledWith(disabledDevice);
    expect(onToggleStatus).toHaveBeenCalledTimes(2);
  });

  it('usa filas tarjeta sin ancho minimo y con etiquetas para movil', () => {
    render(<DevicesTable devices={[device]} />);
    expect(screen.getByRole('region', { name: 'Listado de dispositivos' }))
      .toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('table')).toHaveClass('record-card-table', 'record-card-table-plain');
    expect(screen.getByRole('columnheader', { name: 'Opciones' })).toBeInTheDocument();
    expect(Array.from(screen.getByRole('table').querySelectorAll('col')).map((col) => col.style.width))
      .toEqual(['25%', '14%', '17%', '12%', '14%', '18%']);
    expect(screen.getAllByRole('columnheader')).toHaveLength(6);
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header).toHaveAttribute('scope', 'col');
    }
    expect(screen.getByRole('table').className).not.toContain('min-w-[');
    const headers = screen.getAllByRole('columnheader');
    screen.getAllByRole('cell').forEach((cell, index) => {
      expect(cell).toHaveAttribute('data-label', headers[index].textContent);
    });
  });

  it('omite hardware y capacidades sin quitar la informacion del dispositivo', () => {
    render(<DevicesTable devices={[{
      ...device, hardware_model: 'FG-100E', has_disk: true, max_vdoms: 10,
    }]} />);
    expect(screen.queryByRole('columnheader', { name: 'Hardware / Capacidades' })).not.toBeInTheDocument();
    expect(screen.queryByText('Hardware')).not.toBeInTheDocument();
    expect(screen.queryByText('FG-100E')).not.toBeInTheDocument();
    expect(screen.queryByText('Con disco')).not.toBeInTheDocument();
    expect(screen.queryByText('Límite VDOMs: 10')).not.toBeInTheDocument();
    expect(screen.getByText(device.name)).toBeInTheDocument();
    expect(screen.getByText(`FortiOS v${device.fortios_version}`)).toBeInTheDocument();
    expect(screen.getByText(device.serial_number!)).toBeInTheDocument();
    expect(screen.getByText('Multi-VDOM')).toBeInTheDocument();
  });
});

describe('DevicesTable row selection', () => {
  it('calls onSelectDevice when clicking or pressing Enter on a row', () => {
    const onSelectDevice = vi.fn();
    render(<DevicesTable devices={[device]} onSelectDevice={onSelectDevice} />);

    const row = screen.getByTestId('device-row-device-1');
    fireEvent.click(row);
    fireEvent.keyDown(row, { key: 'Enter' });

    expect(onSelectDevice).toHaveBeenCalledTimes(2);
    expect(onSelectDevice).toHaveBeenCalledWith(device);
  });

  it('does not select the device when clicking row actions', () => {
    const onSelectDevice = vi.fn();
    const onManagePartitions = vi.fn();
    render(
      <DevicesTable
        devices={[device]}
        onSelectDevice={onSelectDevice}
        onManagePartitions={onManagePartitions}
      />,
    );

    fireEvent.click(screen.getByTitle('Consultar particiones lógicas'));

    expect(onManagePartitions).toHaveBeenCalledWith(device);
    expect(onSelectDevice).not.toHaveBeenCalled();
  });

  it('keeps rows non-interactive without onSelectDevice', () => {
    render(<DevicesTable devices={[device]} />);

    expect(screen.getByTestId('device-row-device-1')).not.toHaveAttribute('tabindex');
  });
});

describe('DevicesTable live refresh action', () => {
  it('shows live-audit state and disables device-changing operations', () => {
    const activeDevice = {
      ...device,
      active_operation: 'live_audit',
      is_live_audit_running: true,
    };
    const onSelectDevice = vi.fn();
    render(
      <DevicesTable
        devices={[activeDevice]}
        onTestConnection={vi.fn()}
        onSyncPartitions={vi.fn()}
        onRefreshLive={vi.fn()}
        onEdit={vi.fn()}
        onToggleStatus={vi.fn()}
        onDelete={vi.fn()}
        onManagePartitions={vi.fn()}
        onSelectDevice={onSelectDevice}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Auditoría en vivo en curso');
    expect(screen.getByTitle('Consultar particiones lógicas')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Probar conexión' })).toBeDisabled();
    const actionsButton = screen.getByRole('button', { name: `Más acciones de ${device.name}` });
    expect(actionsButton).toBeDisabled();
    expect(actionsButton).not.toHaveClass('cursor-not-allowed');
    expect(actionsButton).toHaveClass('disabled:hover:bg-transparent');
    expect(screen.getByTestId('device-row-device-1')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('device-row-device-1'));
    fireEvent.keyDown(screen.getByTestId('device-row-device-1'), { key: 'Enter' });
    expect(onSelectDevice).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('disables connection testing while the local live audit is running', () => {
    const onTestConnection = vi.fn();
    render(
      <DevicesTable
        devices={[device]}
        onTestConnection={onTestConnection}
        refreshingLiveId={device.id}
      />,
    );

    const testConnectionButton = screen.getByRole('button', { name: 'Probar conexión' });
    expect(testConnectionButton).toBeDisabled();
    expect(testConnectionButton).toHaveClass('disabled:cursor-default', 'disabled:hover:no-underline');
    fireEvent.click(testConnectionButton);
    expect(onTestConnection).not.toHaveBeenCalled();
  });

  it('offers Actualizar for live devices only and does not select the row', () => {
    const onRefreshLive = vi.fn().mockResolvedValue(undefined);
    const onSelectDevice = vi.fn();
    render(<DevicesTable devices={[device]} onRefreshLive={onRefreshLive} onSelectDevice={onSelectDevice} />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Actualizar' }));
    expect(onRefreshLive).toHaveBeenCalledWith(device);
    expect(onSelectDevice).not.toHaveBeenCalled();
  });

  it.each([
    { target: { ...device, is_active: false }, processing: null },
    { target: device, processing: device.id },
  ])('disables refresh when inactive or processing', ({ target, processing }) => {
    render(<DevicesTable devices={[target]} onRefreshLive={vi.fn()} actionLoadingId={processing} />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de FGT-Core' }));
    expect(screen.getByRole('menuitem', { name: 'Actualizar' })).toBeDisabled();
  });

  it('does not offer a live refresh for config-file devices', () => {
    render(<DevicesTable devices={[{ ...device, registration_source: 'config_file', host: null, port: null }]} onRefreshLive={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Más acciones de FGT-Core' })).not.toBeInTheDocument();
  });
});

describe('DevicesTable offline refresh action', () => {
  const offline: DeviceResponse = {
    ...device,
    id: 'device-offline',
    host: null,
    port: null,
    registration_source: 'config_file',
  };
  const liveActions = {
    onTestConnection: vi.fn().mockResolvedValue(true),
    onSyncPartitions: vi.fn().mockResolvedValue(true),
  };

  it('muestra la ultima actualizacion offline y usa la fecha de carga si aun no tiene actualizacion', () => {
    const { rerender } = render(<DevicesTable devices={[device, offline]} />);
    expect(screen.getAllByText('Última actualización')).toHaveLength(1);
    expect(screen.getByText('Última actualización').parentElement?.querySelector('time'))
      .toHaveAttribute('datetime', offline.updated_at);
    expect(screen.getByText('Última actualización').parentElement?.querySelector('time'))
      .toHaveTextContent(new Date(offline.updated_at).toLocaleDateString('es-CO'));
    expect(screen.getByText('Última actualización').parentElement?.querySelector('time')?.textContent)
      .not.toContain(':');
    rerender(<DevicesTable devices={[{ ...offline, updated_at: '' }]} />);
    expect(screen.getByText('Última actualización').parentElement?.querySelector('time'))
      .toHaveAttribute('datetime', offline.created_at);
    rerender(<DevicesTable devices={[{ ...offline, updated_at: '', created_at: '' }]} />);
    expect(screen.getByText('Fecha no disponible')).toBeInTheDocument();
  });

  it('shows "Actualizar" only for config-file devices instead of Test/Sync', () => {
    const onRefreshConfig = vi.fn();
    const onSelectDevice = vi.fn();
    render(
      <DevicesTable
        devices={[device, offline]}
        onRefreshConfig={onRefreshConfig}
        onSelectDevice={onSelectDevice}
        {...liveActions}
      />,
    );

    expect(screen.queryByRole('menuitem', { name: 'Actualizar' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: `Más acciones de ${offline.name}` })[1]);
    const buttons = screen.getAllByRole('menuitem', { name: 'Actualizar' });
    expect(buttons).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Probar conexión' })).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onRefreshConfig).toHaveBeenCalledWith(offline);
    expect(onSelectDevice).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: `Más acciones de ${device.name}` })[0]);
    expect(screen.getAllByRole('menuitem', { name: 'Sincronizar' })).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  });

  describe('DevicesTable menu de acciones', () => {
    it('permite teclado, cierre y acciones sin seleccionar la fila', async () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const onSelectDevice = vi.fn();
      render(<DevicesTable devices={[device]} onEdit={onEdit} onDelete={onDelete} onSelectDevice={onSelectDevice} />);
      const trigger = screen.getByRole('button', { name: `Más acciones de ${device.name}` });
      expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
      fireEvent.click(trigger);
      const edit = screen.getByRole('menuitem', { name: 'Editar' });
      expect(edit).toHaveFocus();
      fireEvent.keyDown(edit, { key: 'ArrowDown' });
      expect(screen.getByRole('menuitem', { name: 'Eliminar' })).toHaveFocus();
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
      expect(trigger).toHaveFocus();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Editar' }));
      expect(onEdit).toHaveBeenCalledWith(device);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
      expect(onDelete).toHaveBeenCalledWith(device);
      expect(onSelectDevice).not.toHaveBeenCalled();
      fireEvent.click(trigger);
      fireEvent.pointerDown(document.body);
      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    });

    it('conserva carga y resultado de sincronizacion fuera del menu', async () => {
      let complete: (value: boolean) => void = () => {};
      const onSyncPartitions = vi.fn(() => new Promise<boolean>((resolve) => { complete = resolve; }));
      render(<DevicesTable devices={[device]} onSyncPartitions={onSyncPartitions} onTestConnection={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${device.name}` }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Sincronizar' }));
      expect(onSyncPartitions).toHaveBeenCalledWith(device);
      expect(screen.getByRole('status')).toHaveTextContent('Sincronizando...');
      expect(screen.getByRole('button', { name: 'Probar conexión' })).toBeDisabled();
      complete(true);
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Sincronización lista'));
    });
  });

  it('disables "Actualizar" for inactive offline devices and hides it without permission', () => {
    const { rerender } = render(
      <DevicesTable devices={[{ ...offline, is_active: false }]} onRefreshConfig={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${offline.name}` }));
    expect(screen.getByRole('menuitem', { name: 'Actualizar' })).toBeDisabled();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    rerender(<DevicesTable devices={[offline]} />);
    expect(screen.queryByRole('menuitem', { name: 'Actualizar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Más acciones de ${offline.name}` })).not.toBeInTheDocument();
  });
});
