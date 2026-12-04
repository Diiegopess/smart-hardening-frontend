import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  Layers,
  LoaderCircle,
  X,
} from 'lucide-react';
import type {
  ConfigFileInspection,
  DeviceConfigRegistrationResponse,
  RegisterDeviceFromConfigPayload,
} from '../device.types';
import type { Client } from '../../clients/client.types';
import { useConfigFileInspection } from '../useConfigFileInspection';
import { ConfigFileDropzone } from './ConfigFileDropzone';

export interface UploadConfigDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: RegisterDeviceFromConfigPayload) => Promise<DeviceConfigRegistrationResponse>;
  /** Analiza el backup al seleccionarlo: el serial solo se pide si no se detecta. */
  onInspect?: (file: File) => Promise<ConfigFileInspection>;
  clients: Client[];
  loading?: boolean;
  /** Abre el detalle (snapshot) del dispositivo recién registrado. */
  onViewDevice?: (device: DeviceConfigRegistrationResponse) => void;
}

export const UploadConfigDeviceModal: React.FC<UploadConfigDeviceModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onInspect,
  clients,
  loading = false,
  onViewDevice,
}) => {
  const [clientId, setClientId] = useState('');
  const [name, setName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<DeviceConfigRegistrationResponse | null>(null);
  const { inspection, isInspecting, inspectError, inspect, reset } = useConfigFileInspection(onInspect);

  if (!isOpen) return null;

  const serialDetected = inspection?.serial_detected === true;
  const alreadyRegistered = inspection?.already_registered === true;
  // Sin inspección disponible el campo se mantiene visible y opcional (el backend valida).
  const showSerialInput = !onInspect || (inspection !== null && !serialDetected);
  const serialRequired = Boolean(onInspect) && inspection !== null && !serialDetected;
  const inspectionReady = !onInspect || (inspection !== null && !isInspecting && !inspectError);

  const resetAndClose = () => {
    setClientId('');
    setName('');
    setSerialNumber('');
    setFile(null);
    setError(null);
    setRegistered(null);
    reset();
    onClose();
  };

  const handleFileChange = (candidate: File | null) => {
    setFile(candidate);
    setError(null);
    if (candidate) {
      void inspect(candidate);
    } else {
      reset();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!clientId) {
      setError('Selecciona el cliente propietario del dispositivo.');
      return;
    }
    if (!file) {
      setError('Adjunta el archivo de configuración (.conf) del firewall.');
      return;
    }
    if (serialRequired && !serialNumber.trim()) {
      setError('El backup no incluye el número de serie: indícalo para registrar el equipo.');
      return;
    }
    setError(null);
    try {
      const device = await onSubmit({
        file,
        client_id: clientId,
        name: name || null,
        serial_number: serialDetected ? null : serialNumber.trim() || null,
      });
      setRegistered(device);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el dispositivo desde el archivo.');
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-config-title"
        className="bg-surface w-full max-w-xl rounded-2xl shadow-2xl ring-1 ring-black/10 overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-ui flex items-center justify-between">
          <div>
            <h3 id="upload-config-title" className="text-base font-bold text-foreground">
              Registrar Firewall vía Backup (.conf)
            </h3>
            <p className="text-xs text-secondary">
              Para clientes sin acceso VPN: el equipo queda registrado en modo offline y se audita por archivo.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar"
            className="text-secondary hover:text-secondary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {registered ? (
          <div className="p-6 space-y-4" data-testid="config-registration-success">
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-sm space-y-2">
              <p className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Dispositivo "{registered.name}" registrado en modo offline
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                {registered.serial_number && (
                  <span className="bg-surface px-2 py-0.5 rounded-md border border-emerald-200 font-mono">
                    SN: {registered.serial_number}
                  </span>
                )}
                {registered.detected_model && (
                  <span className="bg-surface px-2 py-0.5 rounded-md border border-emerald-200 font-mono">
                    Modelo: {registered.detected_model}
                  </span>
                )}
                <span className="bg-surface px-2 py-0.5 rounded-md border border-emerald-200 font-mono">
                  FortiOS v{registered.fortios_version}
                </span>
                <span className="inline-flex items-center gap-1 bg-surface px-2 py-0.5 rounded-md border border-emerald-200">
                  {registered.has_vdom_enabled ? (
                    <Layers className="w-3 h-3 text-purple-600 dark:text-accent" />
                  ) : (
                    <HardDrive className="w-3 h-3 text-secondary" />
                  )}
                  {registered.has_vdom_enabled
                    ? `${registered.detected_partitions.length} VDOM(s): ${registered.detected_partitions.join(', ')}`
                    : 'Sin particiones (standalone)'}
                </span>
              </div>
              {registered.initial_audits && registered.initial_audits.length > 0 ? (
                <div className="space-y-1" data-testid="config-registration-audits">
                  <p className="text-xs font-semibold text-emerald-900">
                    Snapshots de hardening generados con los perfiles del sistema:
                  </p>
                  <ul className="space-y-1">
                    {registered.initial_audits.map((audit) => (
                      <li
                        key={audit.report_id}
                        className="flex items-center justify-between bg-surface px-2 py-1 rounded-md border border-emerald-200 text-xs"
                      >
                        <span className="font-medium">{audit.profile_name}</span>
                        <span className="font-mono font-semibold">{audit.score.toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-emerald-800">
                    Usa "Ver dispositivo" para consultar el snapshot y exportarlo.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-emerald-800">
                  No hay perfiles del sistema habilitados. Habilítalos en Hardening y usa
                  "Actualizar" en el dispositivo para cargar el archivo y generar nuevos snapshots.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              {onViewDevice && (
                <button
                  type="button"
                  onClick={() => {
                    onViewDevice(registered);
                    resetAndClose();
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-ui text-foreground hover:bg-canvas cursor-pointer"
                >
                  Ver dispositivo
                </button>
              )}
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-brand text-white hover:bg-brand-hover cursor-pointer"
              >
                Finalizar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium flex items-center gap-2 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="config-client" className="block text-xs font-medium text-foreground mb-1">
                Cliente propietario *
              </label>
              <select
                id="config-client"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                disabled={loading}
                className="w-full text-sm px-3 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand bg-surface"
              >
                <option value="">-- Seleccionar cliente --</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} {client.tax_id ? `(${client.tax_id})` : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-secondary">
                Todas las VDOMs detectadas en el archivo se asignarán a este cliente.
              </p>
            </div>

            <div>
              <label htmlFor="config-name" className="block text-xs font-medium text-foreground mb-1">
                Nombre descriptivo (opcional)
              </label>
              <input
                id="config-name"
                type="text"
                value={name}
                maxLength={150}
                onChange={(event) => setName(event.target.value)}
                disabled={loading}
                placeholder="Si se omite, se usa el hostname del backup"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
            </div>

            <ConfigFileDropzone
              file={file}
              onFileChange={handleFileChange}
              onInvalidFile={setError}
              disabled={loading}
              inspection={inspection}
              isInspecting={isInspecting}
            />

            {inspectError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium flex items-center gap-2 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{inspectError}</span>
              </div>
            )}

            {alreadyRegistered && (
              <div
                role="alert"
                data-testid="config-already-registered"
                className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-lg font-medium flex items-center gap-2 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  El firewall con serial {inspection?.serial_number} ya está registrado. Usa el botón
                  "Actualizar" de ese dispositivo para cargar este backup y tomar un nuevo snapshot.
                </span>
              </div>
            )}

            {showSerialInput && (
              <div>
                <label htmlFor="config-serial" className="block text-xs font-medium text-foreground mb-1">
                  Número de serie {serialRequired && '*'}
                </label>
                <input
                  id="config-serial"
                  type="text"
                  value={serialNumber}
                  maxLength={32}
                  onChange={(event) => setSerialNumber(event.target.value.toUpperCase())}
                  disabled={loading}
                  placeholder="Ej. FGT60FTK22061709"
                  className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg font-mono focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand"
                />
                <p className="mt-1 text-[11px] text-secondary">
                  {serialRequired
                    ? 'El backup no incluye el número de serie del equipo. Indícalo para identificarlo y evitar registros duplicados.'
                    : 'Identifica al equipo y evita registros duplicados. Solo es necesario si el backup no lo incluye.'}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-ui text-foreground hover:bg-canvas cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  loading ||
                  !file ||
                  !clientId ||
                  !inspectionReady ||
                  alreadyRegistered ||
                  (serialRequired && !serialNumber.trim())
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-brand text-white hover:bg-brand-hover cursor-pointer disabled:opacity-50"
              >
                {loading && <LoaderCircle className="w-4 h-4 animate-spin" />}
                {loading ? 'Analizando archivo...' : 'Registrar dispositivo'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default UploadConfigDeviceModal;
