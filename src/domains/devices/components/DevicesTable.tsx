import React, { useState } from 'react';
import type { DeviceResponse } from '../device.types';
import { formatDeviceEndpoint, isConfigFileDevice } from '../deviceEndpoint';
import ActionsMenu from '../../../shared/components/ActionsMenu';
import {
  Shield,
  Layers,
  HardDrive,
  Activity,
  Edit,
  RefreshCw,
  Check,
  AlertCircle,
  Network,
  FileUp,
  Trash2,
  Power,
} from 'lucide-react';

interface DevicesTableProps {
  devices: DeviceResponse[];
  actionLoadingId?: string | null;
  onToggleStatus?: (device: DeviceResponse) => void;
  onDelete?: (device: DeviceResponse) => void;
  onManagePartitions?: (device: DeviceResponse) => void;
  onTestConnection?: (device: DeviceResponse) => Promise<boolean>;
  onSyncPartitions?: (device: DeviceResponse) => Promise<boolean>;
  onEdit?: (device: DeviceResponse) => void;
  /** Solo dispositivos offline (.conf): carga un nuevo backup y toma un nuevo snapshot. */
  onRefreshConfig?: (device: DeviceResponse) => void;
  onRefreshLive?: (device: DeviceResponse) => Promise<void>;
  refreshingLiveId?: string | null;
  /** Abre el detalle del dispositivo (último snapshot de hardening). */
  onSelectDevice?: (device: DeviceResponse) => void;
}

export const DevicesTable: React.FC<DevicesTableProps> = ({
  devices,
  actionLoadingId,
  onToggleStatus,
  onDelete,
  onManagePartitions,
  onTestConnection,
  onSyncPartitions,
  onEdit,
  onRefreshConfig,
  onRefreshLive,
  refreshingLiveId,
  onSelectDevice,
}) => {
  const [testingId, setTestingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, 'success' | 'error'>>({});
  const [syncResults, setSyncResults] = useState<Record<string, 'success' | 'error'>>({});

  if (!devices || devices.length === 0) {
    return (
      <div className="p-8 text-center text-secondary">
        No se encontraron dispositivos FortiGate registrados.
      </div>
    );
  }

  const handleTestClick = async (device: DeviceResponse) => {
    if (!onTestConnection) return;
    setTestingId(device.id);

    setTestResults((prev) => {
      const updated = { ...prev };
      delete updated[device.id];
      return updated;
    });

    try {
      const isSuccess = await onTestConnection(device);
      setTestResults((prev) => ({
        ...prev,
        [device.id]: isSuccess ? 'success' : 'error',
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [device.id]: 'error',
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleSyncClick = async (device: DeviceResponse) => {
    if (!onSyncPartitions) return;
    setSyncingId(device.id);

    setSyncResults((prev) => {
      const updated = { ...prev };
      delete updated[device.id];
      return updated;
    });

    try {
      const isSuccess = await onSyncPartitions(device);
      setSyncResults((prev) => ({
        ...prev,
        [device.id]: isSuccess ? 'success' : 'error',
      }));
    } catch {
      setSyncResults((prev) => ({
        ...prev,
        [device.id]: 'error',
      }));
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div role="region" aria-label="Listado de dispositivos" tabIndex={0} className="record-card-scroll">
      <table className="record-card-table record-card-table-plain">
        <caption className="sr-only">Dispositivos registrados y sus opciones disponibles</caption>
        <colgroup className="hidden md:table-column-group">
          <col style={{ width: '25%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '18%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="px-5 py-3.5">Dispositivo / Host</th>
            <th scope="col" className="px-5 py-3.5">SEGMENTACION</th>
            <th scope="col" className="px-5 py-3.5">FortiOS & Serial</th>
            <th scope="col" className="px-5 py-3.5 text-center">Particiones</th>
            <th scope="col" className="px-5 py-3.5 text-center">Estado</th>
            <th scope="col" className="px-5 py-3.5 text-right">Opciones</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((d) => {
            const isProcessing = actionLoadingId === d.id;
            const isTesting = testingId === d.id;
            const isSyncing = syncingId === d.id;
            const isDeviceBusy = Boolean(
              d.active_operation || d.is_live_audit_running || refreshingLiveId === d.id
            );
            const canSelectDevice = Boolean(onSelectDevice && !isDeviceBusy);
            const testStatus = testResults[d.id];
            const syncStatus = syncResults[d.id];

            return (
              <tr
                key={d.id}
                onClick={canSelectDevice ? () => onSelectDevice?.(d) : undefined}
                onKeyDown={
                  canSelectDevice
                    ? (event) => {
                        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          onSelectDevice?.(d);
                        }
                      }
                    : undefined
                }
                tabIndex={canSelectDevice ? 0 : undefined}
                aria-disabled={onSelectDevice && isDeviceBusy ? true : undefined}
                title={
                  onSelectDevice
                    ? isDeviceBusy
                      ? 'Snapshot no disponible mientras hay una auditoría u operación en curso'
                      : 'Ver último snapshot de hardening'
                    : undefined
                }
                data-testid={`device-row-${d.id}`}
                className={`hover:bg-canvas/70 transition-colors ${
                  canSelectDevice ? 'cursor-pointer focus:outline-none focus:bg-brand/5' : ''
                }`}
              >
                <td data-label="Dispositivo / Host" className="px-5 py-4 font-medium text-foreground">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-brand shrink-0" />
                    <span className="min-w-0">{d.name}</span>
                  </div>
                  <div className="text-xs text-secondary font-mono mt-0.5">
                    {formatDeviceEndpoint(d)}
                  </div>
                </td>

                <td data-label="SEGMENTACION" className="px-5 py-4 text-xs font-medium text-foreground">
                  {d.has_vdom_enabled ? (
                    <div className="flex items-center gap-1.5 text-purple-700 dark:text-accent font-medium">
                      <Network className="w-3.5 h-3.5 text-purple-500 dark:text-accent shrink-0" />
                      <span className="min-w-0">Multi-VDOM</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-secondary font-medium">
                      <HardDrive className="w-3.5 h-3.5 text-secondary shrink-0" />
                      <span className="min-w-0">Standalone</span>
                    </div>
                  )}
                </td>

                <td data-label="FortiOS & Serial" className="px-5 py-4 text-xs text-secondary">
                  <div className="font-semibold text-foreground">FortiOS v{d.fortios_version}</div>
                  <div className="font-mono text-secondary text-[11px]">
                    {d.serial_number || <span className="italic">Pendiente de Sync</span>}
                  </div>
                </td>

                <td data-label="Particiones" className="px-5 py-4 text-center" onClick={(event) => event.stopPropagation()}>
                  {onManagePartitions ? (
                    <button
                      type="button"
                      onClick={() => onManagePartitions(d)}
                      disabled={isDeviceBusy}
                      className="inline-flex items-center gap-1.5 bg-transparent text-xs font-medium text-purple-700 dark:text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
                      title="Consultar particiones lógicas"
                    >
                      <Layers className="w-3 h-3" />
                      <span>{d.partitions?.length ?? 'Ver'} Particiones</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-secondary border border-ui">
                      <HardDrive className="w-3 h-3 text-secondary" />
                      <span>Root</span>
                    </span>
                  )}
                </td>

                <td data-label="Estado" className="px-5 py-4 text-center">
                  <span
                    className={`text-xs font-bold uppercase ${
                      d.is_active
                        ? 'text-foreground'
                        : 'text-amber-700'
                    }`}
                  >
                    {d.is_active ? 'Habilitado' : 'Deshabilitado'}
                  </span>
                  {d.is_live_audit_running && (
                    <span
                      role="status"
                      className="mt-1 flex items-center justify-center gap-1 text-[11px] font-medium text-amber-700"
                    >
                      <Activity className="h-3 w-3" />
                      Auditoría en vivo en curso
                    </span>
                  )}
                  {d.active_operation && !d.is_live_audit_running && (
                    <span role="status" className="mt-1 block text-[11px] text-amber-700">
                      Operación en curso
                    </span>
                  )}
                </td>

                <td
                  data-label="Opciones"
                  className="px-5 py-4 text-right"
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="record-card-actions">
                    {refreshingLiveId === d.id && (
                      <span role="status" className="inline-flex items-center gap-1 text-xs text-brand">
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        Actualizando hardening...
                      </span>
                    )}
                    {isConfigFileDevice(d) && (
                      <div className="min-w-0 text-left text-[11px] text-secondary">
                        <div>Última actualización</div>
                        {d.updated_at || d.created_at ? (
                          <time dateTime={d.updated_at || d.created_at} className="font-mono">
                            {new Date(d.updated_at || d.created_at).toLocaleDateString('es-CO')}
                          </time>
                        ) : (
                          <span>Fecha no disponible</span>
                        )}
                      </div>
                    )}
                    {/* BOTÓN TEST */}
                    {onTestConnection && !isConfigFileDevice(d) && (
                      <button
                        type="button"
                        onClick={() => handleTestClick(d)}
                        disabled={isTesting || isProcessing || isSyncing || isDeviceBusy}
                        className={`py-1 bg-transparent text-xs font-medium hover:underline disabled:hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand transition-all disabled:opacity-40 disabled:cursor-default cursor-pointer inline-flex items-center gap-1 ${
                          testStatus === 'success'
                            ? 'text-emerald-700'
                            : testStatus === 'error'
                            ? 'text-rose-700'
                            : 'text-brand'
                        }`}
                      >
                        {isTesting ? (
                          <RefreshCw className="w-3 h-3 animate-spin text-brand" />
                        ) : testStatus === 'success' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : testStatus === 'error' ? (
                          <AlertCircle className="w-3 h-3 text-rose-600" />
                        ) : (
                          <Activity className="w-3 h-3 text-brand" />
                        )}
                        <span>{isTesting ? 'Probando...' : testStatus === 'success' ? 'Conexión OK' : testStatus === 'error' ? 'Reintentar conexión' : 'Probar conexión'}</span>
                      </button>
                    )}

                    {(onEdit || onToggleStatus || onDelete || (onRefreshConfig && isConfigFileDevice(d)) || (onRefreshLive && !isConfigFileDevice(d)) || (d.has_vdom_enabled && onSyncPartitions && !isConfigFileDevice(d))) && (
                    <ActionsMenu
                      key={`${d.id}-${isDeviceBusy ? 'busy' : 'ready'}`}
                      label={`Más acciones de ${d.name}`}
                      disabled={isDeviceBusy}
                    >
                    {onRefreshLive && !isConfigFileDevice(d) && (
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => void onRefreshLive(d)}
                        disabled={isProcessing || isTesting || isSyncing || Boolean(refreshingLiveId) || !d.is_active || isDeviceBusy}
                        title="Ejecutar los perfiles del sistema habilitados y actualizar sus snapshots"
                        className="text-brand"
                      >
                        <RefreshCw className="w-3 h-3 text-brand" />
                        <span>Actualizar</span>
                      </button>
                    )}
                    {onRefreshConfig && isConfigFileDevice(d) && (
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onRefreshConfig(d)}
                        disabled={isProcessing || !d.is_active || isDeviceBusy}
                        title="Cargar un backup más reciente y tomar un nuevo snapshot"
                        className="text-brand"
                      >
                        <FileUp className="w-3 h-3 text-brand" />
                        <span>Actualizar</span>
                      </button>
                    )}

                    {d.has_vdom_enabled && onSyncPartitions && !isConfigFileDevice(d) && (
                      <button role="menuitem" type="button" onClick={() => void handleSyncClick(d)} disabled={isSyncing || isProcessing || isTesting || isDeviceBusy} className="text-brand">
                        <RefreshCw className="h-3 w-3" />
                        Sincronizar
                      </button>
                    )}
                    {onEdit && (
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onEdit(d)}
                        disabled={isProcessing || isDeviceBusy}
                        className="text-brand"
                      >
                        <Edit className="w-3 h-3 text-secondary" />
                        <span>Editar</span>
                      </button>
                    )}

                    {onToggleStatus && (
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onToggleStatus(d)}
                        disabled={isProcessing || isDeviceBusy}
                        className={`${
                          d.is_active
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        <Power className="h-3 w-3" />{d.is_active ? 'Deshabilitar' : 'Habilitar'}
                      </button>
                    )}

                    {onDelete && (
                      <div className="mt-1 border-t border-ui pt-1">
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onDelete(d)}
                        disabled={isProcessing || isDeviceBusy}
                        className="text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />Eliminar
                      </button>
                      </div>
                    )}
                    </ActionsMenu>
                    )}
                    {(isSyncing || syncStatus) && <span role="status" className={`text-xs ${syncStatus === 'error' ? 'text-rose-700' : 'text-secondary'}`}>
                      {isSyncing ? 'Sincronizando...' : syncStatus === 'success' ? 'Sincronización lista' : 'Error de sincronización'}
                    </span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default DevicesTable;