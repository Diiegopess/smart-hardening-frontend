import React, { useState } from 'react';
import { useDevices } from '../domains/devices/useDevices';
import { useClients } from '../domains/clients/useClients';
import DevicesTable from '../domains/devices/components/DevicesTable';
import CreateDeviceModal from '../domains/devices/components/CreateDeviceModal';
import EditDeviceModal from '../domains/devices/components/EditDeviceModal';
import DeleteDeviceModal from '../domains/devices/components/DeleteDeviceModal';
import ManagePartitionsModal from '../domains/devices/components/ManagePartitionsModal';
import UploadConfigDeviceModal from '../domains/devices/components/UploadConfigDeviceModal';
import RefreshConfigDeviceModal from '../domains/devices/components/RefreshConfigDeviceModal';
import { formatDeviceEndpoint, isConfigFileDevice } from '../domains/devices/deviceEndpoint';
import { Plus, ArrowLeft, HardDrive, Network, FileUp } from 'lucide-react';
import type { DeviceResponse, DeviceUpdateRequest } from '../domains/devices/device.types';
import { deviceService } from '../domains/devices/deviceService';
import { useAuth } from '../domains/auth/AuthContext';
import { DeviceSnapshotPanel } from '../domains/hardening/components/DeviceSnapshotPanel';
import { useSystemProfileSnapshots } from '../domains/hardening/useHardening';
import { hardeningService } from '../domains/hardening/hardeningService';
import { parseApiError } from '../shared/utils/errorHandler';
import Button from '../shared/components/Button';

export const DevicesPage: React.FC = () => {
  const { user, hasPermission, hasAnyRole } = useAuth();
  const isAdministrator = Boolean(user?.is_superuser) || hasAnyRole(['ADMIN', 'SUPERADMINISTRADOR']);
  const canCreate = hasPermission('devices:create');
  const canUpdate = hasPermission('devices:update');
  const canDelete = hasPermission('devices:delete');
  const canTestConnection = hasPermission('devices:test_connection');
  const canReadPartitions = hasPermission('vdoms:read');
  const canSyncPartitions = hasPermission('vdoms:create');
  const canReadHardening = hasPermission('hardening:read');
  const canExecuteHardening = hasPermission('hardening:execute');
  const {
    devices,
    supportedVersions,
    isLoading,
    error,
    isTesting,
    createDevice,
    registerDeviceFromConfig,
    inspectConfigFile,
    refreshDeviceFromConfig,
    isUploadingConfig,
    updateDevice,
    deleteDevice,
    testConnection,
    syncDevicePartitions,
  } = useDevices();

  const { clients } = useClients(hasPermission('clients:read'));

  // Estados modales y loaders de acción
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isUploadConfigOpen, setIsUploadConfigOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceResponse | null>(null);
  const [deletingDevice, setDeletingDevice] = useState<DeviceResponse | null>(null);
  const [partitionTargetDevice, setPartitionTargetDevice] = useState<DeviceResponse | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [snapshotDeviceId, setSnapshotDeviceId] = useState<string | null>(null);
  const [deviceView, setDeviceView] = useState<'all' | 'online' | 'config'>('all');
  const [refreshingDevice, setRefreshingDevice] = useState<DeviceResponse | null>(null);
  // Fuerza recargar el panel de snapshot tras "Actualizar" un dispositivo offline.
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [refreshingLiveId, setRefreshingLiveId] = useState<string | null>(null);
  const [liveRefreshFeedback, setLiveRefreshFeedback] = useState<{
    error: boolean; message: string;
  } | null>(null);
  // Se resuelve desde la lista para reflejar ediciones y cerrar el detalle si el equipo se elimina.
  const snapshotDevice = devices.find((device) => device.id === snapshotDeviceId) ?? null;
  const snapshots = useSystemProfileSnapshots(
    snapshotDevice && canReadHardening ? snapshotDevice.id : undefined, snapshotVersion
  );
  const visibleDevices = devices.filter((device) =>
    deviceView === 'all' || (deviceView === 'config' ? isConfigFileDevice(device) : !isConfigFileDevice(device)),
  );
  const currentEditingDevice = editingDevice
    ? devices.find((device) => device.id === editingDevice.id) ?? editingDevice
    : null;
  const currentPartitionTargetDevice = partitionTargetDevice
    ? devices.find((device) => device.id === partitionTargetDevice.id) ?? partitionTargetDevice
    : null;

  const handleTestConnection = async (device: DeviceResponse): Promise<boolean> => {
    try {
      const result = await deviceService.testExistingDeviceConnection(device.id);
      return result.is_reachable;
    } catch {
      return false;
    }
  };

  const handleRefreshLive = async (device: DeviceResponse) => {
    if (refreshingLiveId || !canExecuteHardening || !device.is_active || isConfigFileDevice(device)) return;
    setRefreshingLiveId(device.id);
    setLiveRefreshFeedback(null);
    try {
      const audits = await hardeningService.refreshSystemProfileSnapshots(device.id);
      setSnapshotVersion((version) => version + 1);
      setLiveRefreshFeedback({
        error: false,
        message: `Hardening de ${device.name} actualizado: ${audits.length} ${audits.length === 1 ? 'perfil del sistema evaluado' : 'perfiles del sistema evaluados'}.`,
      });
    } catch (err: unknown) {
      setLiveRefreshFeedback({ error: true, message: parseApiError(err).message });
    } finally {
      setRefreshingLiveId(null);
    }
  };

  const handleSyncPartitions = async (device: DeviceResponse): Promise<boolean> => {
    try {
      await syncDevicePartitions(device.id);
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleStatus = async (device: DeviceResponse) => {
    setActionLoadingId(device.id);
    try {
      await updateDevice(device.id, { is_active: !device.is_active });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmDelete = async (device: DeviceResponse) => {
    setActionLoadingId(device.id);
    try {
      await deleteDevice(device.id);
    } finally {
      setActionLoadingId(null);
      setDeletingDevice(null);
    }
  };

  const handleUpdateSubmit = async (id: string, payload: DeviceUpdateRequest) => {
    await updateDevice(id, payload);
    setEditingDevice(null);
  };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <h1 className="sr-only">Dispositivos</h1>
      {snapshotDevice && refreshingLiveId && (
        <p role="status" className="text-sm text-brand">Actualizando hardening...</p>
      )}
      {liveRefreshFeedback && (
        <div role={liveRefreshFeedback.error ? 'alert' : 'status'}
          className={`border p-3 text-sm ${liveRefreshFeedback.error ? 'border-amber-300 text-amber-700' : 'border-ui text-brand'}`}>
          {liveRefreshFeedback.message}
        </div>
      )}
      {!snapshotDevice && (isAdministrator || canCreate) && (
        <section
          aria-label={isAdministrator ? 'Administración de dispositivos' : 'Registro de dispositivos'}
          className={isAdministrator
            ? 'flex flex-col gap-4 border border-ui bg-surface p-5 font-sans shadow-sm sm:flex-row sm:items-center sm:justify-between'
            : 'flex flex-wrap gap-2'}
        >
          {isAdministrator && (
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-brand">Administración de dispositivos</h2>
              <p className="mt-1 text-sm font-normal text-secondary">
                Registra firewalls en línea o desde archivos .conf y administra sus dispositivos y particiones.
              </p>
            </div>
          )}
          {canCreate && <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar Firewall
          </Button>
          <button
            type="button"
            onClick={() => setIsUploadConfigOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-surface text-brand border border-brand/20 rounded-lg text-sm font-medium hover:bg-brand/5 transition-colors shadow-sm cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Registrar vía Backup (.conf)
          </button>
          </div>}
        </section>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {snapshotDevice ? (
        <section aria-label={`Detalle de ${snapshotDevice.name}`} className="min-w-0 space-y-6 border border-ui bg-surface p-4 sm:p-6 shadow-sm">
              <button
                type="button"
                onClick={() => setSnapshotDeviceId(null)}
                className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium bg-transparent text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver a dispositivos
              </button>
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 border-b border-ui pb-4">
            <div className="min-w-0 lg:w-1/3 lg:shrink-0">
              <div>
                <h2 className="text-lg font-bold text-brand break-words">{snapshotDevice.name}</h2>
                <p className="mt-1 text-xs text-secondary">
                  Última actualización: {snapshotDevice.updated_at || snapshotDevice.created_at ? (
                    <time dateTime={snapshotDevice.updated_at || snapshotDevice.created_at} className="font-mono">
                      {new Date(snapshotDevice.updated_at || snapshotDevice.created_at).toLocaleDateString('es-CO')}
                    </time>
                  ) : 'Fecha no disponible'}
                </p>
                <p className="text-xs text-secondary font-mono break-all">
                  {formatDeviceEndpoint(snapshotDevice)} · FortiOS v{snapshotDevice.fortios_version}
                </p>
                <p className="mt-1 text-xs text-secondary font-mono break-all">
                  Serial: {snapshotDevice.serial_number || 'No disponible'}
                </p>
              <span className={`mt-2 inline-flex items-center gap-1.5 text-xs font-bold ${snapshotDevice.has_vdom_enabled ? 'text-purple-700 dark:text-accent' : 'text-secondary'}`}>
                {snapshotDevice.has_vdom_enabled ? (
                  <>
                    <Network className="w-3.5 h-3.5 text-purple-500 dark:text-accent" />
                    Multi-VDOM
                  </>
                ) : (
                  <>
                    <HardDrive className="w-3.5 h-3.5 text-secondary" />
                    Standalone
                  </>
                )}
              </span>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              {snapshots.status === 'loading' && (
                <p role="status" className="text-sm text-secondary">Cargando métricas de cumplimiento...</p>
              )}
              {snapshots.status === 'error' && (
                <div role="alert" className="text-sm text-amber-700 dark:text-amber-300">
                  <p>{snapshots.error}</p>
                  <button type="button" onClick={snapshots.refetch} className="mt-2 text-brand hover:underline cursor-pointer">
                    Reintentar
                  </button>
                </div>
              )}
              {snapshots.status === 'empty' && (
                <p className="text-sm text-secondary">No hay perfiles del sistema habilitados.</p>
              )}
              <div role="group" aria-label="Cumplimiento por perfil del sistema" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshots.profiles.map((profile) => (
                  <button
                    key={profile.profile_id}
                    type="button"
                    aria-pressed={snapshots.selectedProfileId === profile.profile_id}
                    onClick={() => snapshots.selectProfile(profile.profile_id)}
                    className={`min-w-0 border bg-surface p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer ${
                      snapshots.selectedProfileId === profile.profile_id ? 'border-brand' : 'border-ui hover:border-slate-400'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-brand break-words">{profile.profile_name}</span>
                    {profile.snapshot ? (
                      <>
                        <span className="mt-2 block text-2xl font-bold text-brand">{profile.snapshot.score.toLocaleString('es-CO', { maximumFractionDigits: 2 })}%</span>
                        <span className="block text-xs text-secondary">Cumplimiento consolidado</span>
                        <time dateTime={profile.snapshot.executed_at} className="mt-1 block text-xs font-mono text-secondary">
                          {new Date(profile.snapshot.executed_at).toLocaleDateString('es-CO')}
                        </time>
                      </>
                    ) : <span className="mt-2 block text-xs text-secondary">Sin snapshot guardado</span>}
                  </button>
                ))}
              </div>
              {canUpdate && isConfigFileDevice(snapshotDevice) && snapshotDevice.is_active && (
                <button
                  type="button"
                  onClick={() => setRefreshingDevice(snapshotDevice)}
                  title="Cargar un backup más reciente y tomar un nuevo snapshot"
                  className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium bg-transparent text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Actualizar
                </button>
              )}
            </div>
          </div>

          {snapshots.status === 'found' && <DeviceSnapshotPanel
            key={`${snapshotDevice.id}-${snapshotVersion}-${snapshots.selectedProfileId}`}
            deviceId={snapshotDevice.id}
            snapshot={snapshots.selectedReport}
            embedded
            emptyTitle="Sin snapshot guardado para este perfil"
            emptyHint="Este perfil todavía no tiene un snapshot. Registra una nueva evaluación desde Hardening o actualiza el archivo .conf."
          />}
        </section>
      ) : (
        <div className="min-w-0">
          <div role="group" aria-label="Vista de dispositivos" className="mb-4 flex flex-wrap gap-2">
            {([
              ['all', 'Todos los dispositivos'],
              ['online', 'Dispositivos en línea'],
              ['config', 'Dispositivos fuera de línea'],
            ] as const).map(([view, label]) => (
              <button
                key={view}
                type="button"
                aria-pressed={deviceView === view}
                aria-controls="devices-list"
                onClick={() => setDeviceView(view)}
                className="navbar-link relative bg-transparent px-3 py-2 text-sm text-foreground aria-pressed:text-brand aria-pressed:font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
          <div id="devices-list">
          {isLoading && devices.length === 0 ? (
            <div className="p-8 text-center text-secondary">Cargando dispositivos...</div>
          ) : visibleDevices.length === 0 ? (
            <p role="status" className="p-8 text-center text-secondary">
              No hay dispositivos en esta vista.
            </p>
          ) : (
            <DevicesTable
              devices={visibleDevices}
              actionLoadingId={actionLoadingId ?? refreshingLiveId}
              onTestConnection={canTestConnection ? handleTestConnection : undefined}
              onSyncPartitions={canSyncPartitions ? handleSyncPartitions : undefined}
              onToggleStatus={canUpdate ? handleToggleStatus : undefined}
              onEdit={canUpdate ? (device) => setEditingDevice(device) : undefined}
              onRefreshConfig={canUpdate ? (device) => setRefreshingDevice(device) : undefined}
              onRefreshLive={canExecuteHardening ? handleRefreshLive : undefined}
              refreshingLiveId={refreshingLiveId}
              onDelete={canDelete ? (device) => setDeletingDevice(device) : undefined}
              onManagePartitions={canReadPartitions ? (device) => setPartitionTargetDevice(device) : undefined}
              onSelectDevice={canReadHardening ? (device) => setSnapshotDeviceId(device.id) : undefined}
            />
          )}
          </div>
        </div>
      )}

      {/* Modales */}
      {canCreate && <UploadConfigDeviceModal
        isOpen={isUploadConfigOpen}
        onClose={() => setIsUploadConfigOpen(false)}
        onSubmit={registerDeviceFromConfig}
        onInspect={inspectConfigFile}
        clients={clients}
        loading={isUploadingConfig}
        onViewDevice={canReadHardening ? (device) => setSnapshotDeviceId(device.id) : undefined}
      />}

      {canUpdate && <RefreshConfigDeviceModal
        isOpen={refreshingDevice !== null}
        device={refreshingDevice}
        onClose={() => setRefreshingDevice(null)}
        onSubmit={async (deviceId, file, serialNumber) => {
          const refreshed = await refreshDeviceFromConfig(deviceId, file, serialNumber);
          setSnapshotVersion((version) => version + 1);
          return refreshed;
        }}
        onInspect={inspectConfigFile}
        loading={isUploadingConfig}
        onViewDevice={canReadHardening ? (device) => setSnapshotDeviceId(device.id) : undefined}
      />}

      {canCreate && <CreateDeviceModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={async (data) => {
          await createDevice(data);
          setIsCreateModalOpen(false);
        }}
        onTestConnection={testConnection}
        canTestConnection={canTestConnection}
        clients={clients}
        supportedVersions={supportedVersions}
        testingConnection={isTesting}
      />}

      {canUpdate && currentEditingDevice && <EditDeviceModal
        isOpen={!!currentEditingDevice}
        device={currentEditingDevice}
        onClose={() => setEditingDevice(null)}
        onSubmit={handleUpdateSubmit}
        onTestConnection={testConnection}
        onTestExistingConnection={(deviceId) => deviceService.testExistingDeviceConnection(deviceId)}
        canTestConnection={canTestConnection}
        clients={clients}
        canEditClient={
          hasPermission('clients:read') && hasPermission('vdoms:read')
        }
        testingConnection={isTesting}
      />}

      {canDelete && <DeleteDeviceModal
        isOpen={!!deletingDevice}
        device={deletingDevice}
        onClose={() => setDeletingDevice(null)}
        onConfirm={handleConfirmDelete}
      />}

      {canReadPartitions && <ManagePartitionsModal
        isOpen={!!currentPartitionTargetDevice}
        device={currentPartitionTargetDevice}
        onClose={() => setPartitionTargetDevice(null)}
        clients={clients}
        canSync={
          canSyncPartitions &&
          !currentPartitionTargetDevice?.active_operation &&
          !currentPartitionTargetDevice?.is_live_audit_running
        }
      />}
    </div>
  );
};

export default DevicesPage;