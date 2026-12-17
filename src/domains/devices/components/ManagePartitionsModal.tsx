import React, { useCallback, useEffect, useState } from 'react';
import type { DeviceResponse, DevicePartition } from '../device.types';
import { formatDeviceEndpoint } from '../deviceEndpoint';
import { deviceService } from '../deviceService';
import type { Client } from '../../clients/client.types';
import { parseApiError } from '../../../shared/utils/errorHandler';
import { AlertCircle, Layers, RefreshCw, Shield, X } from 'lucide-react';

interface ManagePartitionsModalProps {
  isOpen: boolean;
  device: DeviceResponse | null;
  onClose: () => void;
  clients?: Client[];
  canSync?: boolean;
}

const PARTITION_KIND_LABELS: Record<DevicePartition['kind'], string> = {
  vdom: 'VDOM',
  adom: 'ADOM',
  system: 'Sistema',
  default: 'Default',
};

export const ManagePartitionsModal: React.FC<ManagePartitionsModalProps> = ({
  isOpen,
  device,
  onClose,
  clients = [],
  canSync = false,
}) => {
  const [partitions, setPartitions] = useState<DevicePartition[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deviceId = device?.id;

  const loadPartitions = useCallback(async () => {
    if (!deviceId) return;
    setLoading(true);
    setError(null);
    try {
      setPartitions(await deviceService.getDevicePartitions(deviceId));
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    if (!isOpen || !deviceId) return;

    let isCurrent = true;
    deviceService
      .getDevicePartitions(deviceId)
      .then((result) => {
        if (isCurrent) setPartitions(result);
      })
      .catch((err: unknown) => {
        if (isCurrent) setError(parseApiError(err).message);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [isOpen, deviceId]);

  if (!isOpen || !device) return null;

  const handleClose = () => {
    setPartitions([]);
    setError(null);
    setLoading(true);
    onClose();
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await deviceService.syncDevicePartitions(device.id, 'vdom');
      await loadPartitions();
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-ui flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 bg-canvas border-b border-ui flex justify-between items-center shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-purple-600 dark:text-accent" />
              <h3 className="text-base font-bold text-foreground">
                Particiones: {device.name}
              </h3>
            </div>
            <p className="text-xs text-secondary font-mono mt-0.5 pl-7">
              {formatDeviceEndpoint(device)} • FortiOS v{device.fortios_version}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar"
            className="text-secondary hover:text-secondary rounded-lg p-1 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 text-center text-sm text-secondary flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-purple-600 dark:text-accent" />
              <span>Cargando particiones...</span>
            </div>
          ) : partitions.length === 0 ? (
            <div className="py-12 text-center text-sm text-secondary">
              No hay particiones registradas en este dispositivo.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-foreground">
                <thead className="bg-muted text-secondary uppercase font-semibold">
                  <tr>
                    <th className="px-3.5 py-2.5 rounded-l-lg">Nombre</th>
                    <th className="px-3.5 py-2.5">Tipo</th>
                    <th className="px-3.5 py-2.5">Cliente</th>
                    <th className="px-3.5 py-2.5 text-center rounded-r-lg">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ui">
                  {partitions.map((partition) => (
                    <tr key={partition.id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-3.5 py-3 font-semibold text-foreground font-mono">
                        {partition.name}
                      </td>
                      <td className="px-3.5 py-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-muted text-foreground border border-ui">
                          {partition.is_root && <Shield className="w-3 h-3 text-brand" />}
                          {PARTITION_KIND_LABELS[partition.kind]}
                          {partition.is_root ? ' • Principal' : ''}
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        {clients.find((client) => client.id === partition.client_id)?.name ??
                          (partition.client_id
                            ? `Cliente ${partition.client_id.slice(0, 8)}`
                            : 'Sin asignar')}
                      </td>
                      <td className="px-3.5 py-3 text-center">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            partition.is_active ? 'bg-emerald-500' : 'bg-gray-300'
                          }`}
                          title={partition.is_active ? 'Activa' : 'Inactiva'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 text-xs text-secondary">
            La asignación del cliente propietario se edita desde el formulario del dispositivo.
          </p>
        </div>

        <div className="px-6 py-3 bg-canvas border-t border-ui flex justify-between shrink-0">
          {canSync ? (
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-medium rounded-lg bg-brand text-white hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar VDOMs
            </button>
          ) : <span />}
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-1.5 text-xs font-medium rounded-lg border border-ui bg-surface text-foreground hover:bg-muted transition-colors cursor-pointer shadow-sm"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ManagePartitionsModal;
