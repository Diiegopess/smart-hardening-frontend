import React, { useEffect, useState } from 'react';
import type {
  DeviceResponse,
  DeviceUpdateRequest,
  TestConnectionRequest,
  ConnectivityCheckResult,
} from '../device.types';
import { X, Shield, Network, HardDrive } from 'lucide-react';
import type { Client } from '../../clients/client.types';
import { deviceService } from '../deviceService';
import { parseApiError } from '../../../shared/utils/errorHandler';
import { isConfigFileDevice } from '../deviceEndpoint';
import { DeviceHardwareDetails } from './DeviceHardwareDetails';

interface EditDeviceModalProps {
  isOpen: boolean;
  device: DeviceResponse | null;
  onClose: () => void;
  onSubmit: (id: string, payload: DeviceUpdateRequest) => Promise<void>;
  onTestConnection: (payload: TestConnectionRequest) => Promise<ConnectivityCheckResult>;
  onTestExistingConnection: (deviceId: string) => Promise<ConnectivityCheckResult>;
  testingConnection?: boolean;
  canTestConnection?: boolean;
  clients?: Client[];
  canEditClient?: boolean;
}

export const EditDeviceModal: React.FC<EditDeviceModalProps> = ({
  isOpen,
  device,
  onClose,
  onSubmit,
  onTestConnection,
  onTestExistingConnection,
  testingConnection = false,
  canTestConnection = true,
  clients = [],
  canEditClient = false,
}) => {
  const [name, setName] = useState(device?.name ?? '');
  const [host, setHost] = useState(device?.host ?? '');
  const [port, setPort] = useState(device?.port ?? 8443);
  const [fortiosVersion, setFortiosVersion] = useState(device?.fortios_version ?? '7.2');
  const [apiToken, setApiToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientLoading, setClientLoading] = useState(true);
  const [clientLoadedForDeviceId, setClientLoadedForDeviceId] = useState<string | null>(null);
  const [clientLoadFailedForDeviceId, setClientLoadFailedForDeviceId] = useState<string | null>(null);

  const [testResult, setTestResult] = useState<ConnectivityCheckResult | null>(null);
  const [detectedVersionLabel, setDetectedVersionLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deviceId = device?.id;

  useEffect(() => {
    if (!isOpen || !deviceId || !canEditClient) return;
    let cancelled = false;

    deviceService
      .getDevicePartitions(deviceId)
      .then((partitions) => {
        if (!cancelled) {
          const rootPartition = partitions.find((partition) => partition.is_root);
          if (!rootPartition) {
            throw new Error('No se pudo determinar la partición principal del dispositivo.');
          }
          setClientId(rootPartition.client_id ?? '');
          setClientLoadedForDeviceId(deviceId);
          setClientLoadFailedForDeviceId(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(parseApiError(err).message);
          setClientLoadFailedForDeviceId(deviceId);
        }
      })
      .finally(() => {
        if (!cancelled) setClientLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, deviceId, canEditClient]);

  if (!isOpen || !device) return null;

  // Los equipos registrados por backup no tienen coordenadas ni token editables.
  const isOffline = isConfigFileDevice(device);
  const deviceOperationActive = Boolean(
    device.active_operation || device.is_live_audit_running
  );

  const clientLoadFailed = clientLoadFailedForDeviceId === device.id;
  const isClientLoading =
    clientLoading ||
    (clientLoadedForDeviceId !== device.id && !clientLoadFailed);

  const parseFortiOSVersion = (rawVersion: string): string => {
    if (rawVersion.includes('mock')) return 'mock';
    const match = rawVersion.match(/\d+\.\d+/);
    return match ? match[0] : '7.2';
  };

  const handleTest = async () => {
    if (deviceOperationActive) return;
    if (!host.trim()) {
      setError('El Host / IP es requerido para probar la conexión.');
      return;
    }

    setError(null);
    try {
      let result: ConnectivityCheckResult;

      if (apiToken.trim()) {
        result = await onTestConnection({
          host: host.trim(),
          port: Number(port) || 8443,
          api_token: apiToken.trim(),
        });
      } else {
        result = await onTestExistingConnection(device.id);
      }

      setTestResult(result);

      if (result.is_reachable && result.detected_version) {
        const cleanVersion = parseFortiOSVersion(result.detected_version);
        setFortiosVersion(cleanVersion);
        setDetectedVersionLabel(result.detected_version);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al probar conexión';
      setError(message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deviceOperationActive) {
      setError('No se puede modificar el dispositivo mientras una operación está en curso.');
      return;
    }
    if (canEditClient && clientLoadFailed) {
      setError('No se pudo cargar el cliente actual del dispositivo. Cierra y vuelve a abrir el formulario.');
      return;
    }
    if (canEditClient && !device.has_vdom_enabled && !clientId) {
      setError('En modo Standalone debes seleccionar el Cliente propietario.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const payload: DeviceUpdateRequest = isOffline
        ? { name: name.trim() }
        : {
            name: name.trim(),
            host: host.trim(),
            port: Number(port) || 8443,
            fortios_version: parseFortiOSVersion(fortiosVersion ?? '7.2'),
          };

      if (!isOffline && apiToken.trim()) {
        payload.api_token = apiToken.trim();
      }
      if (canEditClient) {
        payload.client_id = clientId || null;
      }

      await onSubmit(device.id, payload);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error al actualizar el dispositivo.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto zoom-in-95 duration-150">
        <div className="flex justify-between items-start p-5 border-b border-ui">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-brand" />
              <h3 className="font-bold text-foreground">Editar Firewall: {device.name}</h3>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-secondary mt-1 pl-7">
              {device.has_vdom_enabled ? (
                <>
                  <Network className="w-3.5 h-3.5 text-purple-600 dark:text-accent" />
                  <span>Modo Multi-VDOM (Particionado)</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 text-secondary" />
                  <span>Modo Standalone (Partición Root)</span>
                </>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-secondary hover:text-secondary cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm">
          {device.is_live_audit_running && (
            <p
              role="status"
              className="border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
            >
              Auditoría en vivo en curso. La edición y las consultas al FortiGate están deshabilitadas.
            </p>
          )}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
              {error}
            </div>
          )}

          {testResult && (
            <div
              className={`p-3 border text-xs rounded-lg font-medium flex items-center justify-between ${
                testResult.is_reachable
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span>
                {testResult.is_reachable
                  ? `Conexión exitosa. Versión: ${
                      testResult.detected_version || 'Detectada'
                    } | Latencia: ${testResult.latency_ms || 0}ms`
                  : `Fallo de conexión: ${testResult.error_message || 'No alcanzable'}`}
              </span>
              {testResult.serial_number && (
                <span className="font-mono text-[11px] bg-surface/70 px-2 py-0.5 rounded border border-emerald-300">
                  SN: {testResult.serial_number}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-secondary mb-1">Nombre</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm border-ui focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1">
                Versión FortiOS
              </label>
              <input
                type="text"
                disabled
                readOnly
                value={
                  detectedVersionLabel
                    ? `${detectedVersionLabel} (Auto)`
                    : testingConnection
                    ? 'Detectando...'
                    : `${fortiosVersion} (Actual)`
                }
                className={`w-full text-xs px-3 py-2 border rounded-md font-medium transition-all ${
                  detectedVersionLabel
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold'
                    : 'bg-muted text-secondary border-ui'
                }`}
              />
            </div>
          </div>

          {isOffline ? (
            <div
              data-testid="offline-device-note"
              className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900"
            >
              Dispositivo registrado desde archivo .conf (offline). No tiene Host, Puerto ni API Token;
              sus auditorías se ejecutan cargando un backup actualizado en Hardening.
            </div>
          ) : (
          <>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-secondary mb-1">Host / IP</label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm border-ui font-mono focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-secondary mb-1">Puerto</label>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                className="w-full border rounded-md px-3 py-2 text-sm border-ui font-mono focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-secondary mb-1">
              API Token (Dejar vacío para mantener el actual)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                placeholder="••••••••••••••••"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                className="w-full border rounded-md px-3 py-2 text-sm border-ui font-mono focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
              {canTestConnection && <button
                type="button"
                onClick={handleTest}
                disabled={testingConnection || deviceOperationActive}
                className="px-3.5 py-2 text-xs font-medium bg-muted text-foreground hover:bg-muted rounded-md border border-ui transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {testingConnection ? 'Probando...' : 'Test'}
              </button>}
            </div>
          </div>
          </>
          )}

          {canEditClient && (
            <div className="rounded-lg border border-ui bg-canvas p-3">
              <label className="mb-1 block text-xs font-semibold text-secondary">
                {device.has_vdom_enabled
                  ? 'Cliente asignado a la partición principal (opcional)'
                  : 'Cliente propietario (requerido)'}
              </label>
              <select
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                disabled={isClientLoading || clientLoadFailed || isSubmitting}
                className="w-full rounded-md border border-ui bg-surface px-3 py-2 text-sm focus:border-brand focus:outline-hidden focus:ring-2 focus:ring-brand/20 disabled:bg-muted"
              >
                <option value="">
                  {isClientLoading
                    ? 'Cargando cliente actual...'
                    : device.has_vdom_enabled
                    ? 'Sin asignar / Uso interno'
                    : 'Seleccionar cliente...'}
                </option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} {client.tax_id ? `(${client.tax_id})` : ''}
                  </option>
                ))}
              </select>
              {device.has_vdom_enabled && (
                <p className="mt-1 text-[11px] text-secondary">
                  La asignación de cliente corresponde a la partición principal del dispositivo.
                </p>
              )}
            </div>
          )}

          <DeviceHardwareDetails device={device} partitions={device.partitions} />

          <div className="flex justify-end gap-2 pt-3 border-t border-ui">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border rounded-md text-secondary hover:bg-canvas cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                deviceOperationActive ||
                (canEditClient && (isClientLoading || clientLoadFailed))
              }
              className="px-4 py-2 bg-brand text-white rounded-md hover:bg-brand-hover disabled:opacity-50 cursor-pointer font-medium transition-colors"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditDeviceModal;