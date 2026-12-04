import React, { useEffect, useState } from 'react';
import { deviceService } from '../deviceService';
import type { DeviceResponse } from '../device.types';
import { formatDeviceEndpoint } from '../deviceEndpoint';
import { parseApiError } from '../../../shared/utils/errorHandler';

interface ClientDevicesModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
  clientName?: string;
}

export const ClientDevicesModal: React.FC<ClientDevicesModalProps> = ({
  isOpen,
  onClose,
  clientId,
  clientName,
}) => {
  const [devices, setDevices] = useState<DeviceResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && clientId) {
      const loadDevices = async () => {
        setLoading(true);
        setError(null);
        try {
          const data = await deviceService.getAllDevices(clientId);
          setDevices(data);
        } catch (err) {
          setError(parseApiError(err).message);
        } finally {
          setLoading(false);
        }
      };

      loadDevices();
    } else {
      setDevices([]);
      setError(null);
    }
  }, [isOpen, clientId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-2xl overflow-hidden border border-ui zoom-in-95 duration-150">
        {/* Cabecera */}
        <div className="px-6 py-4 bg-canvas border-b border-ui flex justify-between items-center">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Dispositivos Asignados
            </h3>
            {clientName && (
              <p className="text-xs text-secondary font-normal mt-0.5">
                Cliente: <span className="font-medium text-foreground">{clientName}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-secondary hover:text-secondary rounded-lg p-1 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Contenido */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {loading && (
            <div className="py-8 text-center text-sm text-secondary">
              Cargando dispositivos asociados...
            </div>
          )}

          {error && (
            <div className="p-3 mb-4 rounded-md bg-rose-50 text-rose-700 text-xs border border-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && devices.length === 0 && (
            <div className="py-8 text-center text-sm text-secondary italic">
              Este cliente no tiene particiones ni dispositivos FortiGate asignados.
            </div>
          )}

          {!loading && !error && devices.length > 0 && (
            <div role="region" aria-label="Dispositivos del cliente" tabIndex={0} className="record-card-scroll">
              <table className="record-card-table record-card-table-plain table-auto">
                <caption className="sr-only">Dispositivos asociados al cliente</caption>
                <thead>
                  <tr>
                    <th scope="col" className="px-3 py-2">Nombre</th>
                    <th scope="col" className="px-3 py-2">Host / IP</th>
                    <th scope="col" className="px-3 py-2">Versión</th>
                    <th scope="col" className="px-3 py-2">Modo</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((dev) => (
                    <tr key={dev.id} className="hover:bg-canvas">
                      <td data-label="Nombre" className="px-3 py-2.5 font-medium text-foreground whitespace-nowrap">{dev.name}</td>
                      <td data-label="Host / IP" className="px-3 py-2.5 font-mono text-secondary">
                        {formatDeviceEndpoint(dev)}
                      </td>
                      <td data-label="Versión" className="px-3 py-2.5">FortiOS {dev.fortios_version}</td>
                      <td data-label="Modo" className="px-3 py-2.5">
                        {dev.has_vdom_enabled ? (
                          <span className="text-[11px] font-medium text-purple-700 dark:text-accent">
                            Multi-VDOM
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-secondary">
                            Standalone
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pie de modal */}
        <div className="px-6 py-3 bg-canvas border-t border-ui flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium rounded-md border border-ui bg-surface text-foreground hover:bg-muted transition-colors shadow-sm cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ClientDevicesModal;