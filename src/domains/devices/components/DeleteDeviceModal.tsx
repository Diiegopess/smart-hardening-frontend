import React, { useState } from 'react';
import type { DeviceResponse } from '../device.types';
import { formatDeviceEndpoint } from '../deviceEndpoint';
import { AlertTriangle, X, ShieldAlert } from 'lucide-react';

interface DeleteDeviceModalProps {
  isOpen: boolean;
  device: DeviceResponse | null;
  onClose: () => void;
  onConfirm: (device: DeviceResponse) => Promise<void>;
}

export const DeleteDeviceModal: React.FC<DeleteDeviceModalProps> = ({
  isOpen,
  device,
  onClose,
  onConfirm,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isOpen || !device) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirm(device);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Encabezado */}
        <div className="flex justify-between items-center p-5 border-b border-ui bg-rose-50/50">
          <div className="flex items-center gap-2.5 text-rose-600">
            <div className="p-2 bg-rose-100 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h3 className="font-bold text-foreground leading-tight">Eliminar Firewall</h3>
              <p className="text-xs text-rose-600 font-medium">Esta acción no se puede deshacer</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-secondary hover:text-secondary cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Resumen del equipo */}
        <div className="p-5 space-y-4">
          <p className="text-sm text-secondary">
            Estás a punto de eliminar el siguiente firewall de la plataforma:
          </p>

          <div className="bg-canvas border border-ui rounded-lg p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-secondary font-medium">Dispositivo:</span>
              <span className="font-bold text-foreground">{device.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-secondary font-medium">Host / IP:</span>
              <span className="font-mono text-foreground">{formatDeviceEndpoint(device)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-secondary font-medium">Modo Operativo:</span>
              <span className="font-semibold text-foreground">
                {device.has_vdom_enabled ? 'Multi-VDOM' : 'Standalone (Partición Root)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-secondary font-medium">Versión FortiOS:</span>
              <span className="text-foreground font-mono">v{device.fortios_version}</span>
            </div>
            {device.serial_number && (
              <div className="flex justify-between">
                <span className="text-secondary font-medium">Número de Serie:</span>
                <span className="font-mono text-foreground">{device.serial_number}</span>
              </div>
            )}
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-800">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Advertencia de integridad:</strong> Todas las particiones (VDOMs) asociadas a este hardware serán eliminadas en cascada por la base de datos.
            </span>
          </div>
        </div>

        {/* Botones de acción */}
        <div className="flex justify-end gap-2 p-4 bg-canvas border-t border-ui">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 border border-ui rounded-md text-sm font-medium text-foreground bg-surface hover:bg-canvas cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="px-4 py-2 bg-rose-600 text-white rounded-md text-sm font-medium hover:bg-rose-700 cursor-pointer disabled:opacity-50 transition-colors shadow-sm"
          >
            {isDeleting ? 'Eliminando...' : 'Sí, eliminar'}
          </button>
        </div>

      </div>
    </div>
  );
};

export default DeleteDeviceModal;