import React, { useState } from 'react';
import type {
  DeviceCreateRequest,
  TestConnectionRequest,
  ConnectivityCheckResult,
  FortiOSVersionOption,
} from '../device.types';
import type { Client } from '../../clients/client.types';
import { DeviceHardwareDetails } from './DeviceHardwareDetails';
import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  Layers,
  LoaderCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

export interface CreateDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: DeviceCreateRequest) => Promise<void>;
  onTestConnection: (payload: TestConnectionRequest) => Promise<ConnectivityCheckResult>;
  clients: Client[];
  supportedVersions?: FortiOSVersionOption[];
  loading?: boolean;
  testingConnection?: boolean;
  canTestConnection?: boolean;
}

export const CreateDeviceModal: React.FC<CreateDeviceModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onTestConnection,
  clients,
  loading = false,
  testingConnection = false,
  canTestConnection = true,
}) => {
  const [formData, setFormData] = useState<DeviceCreateRequest>({
    name: '',
    host: '',
    port: 12443,
    fortios_version: '7.2',
    api_token: '',
    client_id: null,
    is_active: true,
  });

  const [testResult, setTestResult] = useState<ConnectivityCheckResult | null>(null);
  const [detectedVersionLabel, setDetectedVersionLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasSuccessfulConnectivityTest = testResult?.is_reachable === true;

  const updateConnectionDetails = (
    changes: Partial<Pick<DeviceCreateRequest, 'host' | 'port' | 'api_token'>>
  ) => {
    setFormData((previous) => ({
      ...previous,
      ...changes,
      fortios_version: '7.2',
    }));
    setTestResult(null);
    setDetectedVersionLabel(null);
  };

  if (!isOpen) return null;

  const parseFortiOSVersion = (rawVersion: string): string => {
    if (rawVersion.includes('mock')) return 'mock';
    const match = rawVersion.match(/\d+\.\d+/);
    return match ? match[0] : '7.2';
  };

  const handleTest = async () => {
    if (!formData.host.trim() || !formData.api_token.trim()) {
      setError('Host y API Token son requeridos para probar la conexión.');
      return;
    }
    setError(null);
    setTestResult(null);
    setDetectedVersionLabel(null);
    try {
      const result = await onTestConnection({
        host: formData.host.trim(),
        port: Number(formData.port) || 12443,
        api_token: formData.api_token.trim(),
      });
      setTestResult(result);

      if (result.is_reachable) {
        // Auto-detección de Versión
        if (result.detected_version) {
          const cleanVersion = parseFortiOSVersion(result.detected_version);
          setFormData((prev) => ({ ...prev, fortios_version: cleanVersion }));
          setDetectedVersionLabel(result.detected_version);
        }

      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al probar conexión';
      setError(message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.host.trim() || !formData.api_token.trim()) {
      setError('Nombre, Host y API Token son campos obligatorios.');
      return;
    }

    try {
      setError(null);
      const cleanPayload: DeviceCreateRequest = {
        ...formData,
        name: formData.name.trim(),
        host: formData.host.trim(),
        api_token: formData.api_token.trim(),
        port: Number(formData.port) || 12443,
        fortios_version: parseFortiOSVersion(formData.fortios_version ?? '7.2'),
        client_id: formData.client_id || null,
        ...(testResult?.platform_type ? { platform_type: testResult.platform_type } : {}),
      };

      await onSubmit(cleanPayload);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error al registrar el dispositivo FortiGate.';
      setError(message);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-surface w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl ring-1 ring-black/10 overflow-y-auto">
        <div className="px-6 py-4 border-b border-ui flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-foreground">Registrar Firewall FortiGate</h3>
            <p className="text-xs text-secondary">
              Conecta un dispositivo físico o virtual mediante REST API
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-secondary hover:text-secondary transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {testResult && (
            <div
              className={`p-3.5 border text-xs rounded-xl font-medium flex items-center justify-between ${
                testResult.is_reachable
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  {testResult.is_reachable ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <span>
                    {testResult.is_reachable
                      ? `Conexión exitosa. Tipo: ${testResult.detected_device_type || 'FortiGate'}. Versión: ${testResult.detected_version || 'No detectada'}`
                      : `Fallo de conexión: ${testResult.error_message}`}
                  </span>
                </div>
                <div
                  className={`flex flex-wrap items-center gap-2 text-[11px] ${
                    testResult.is_reachable ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {testResult.latency_ms != null && (
                    <span>Latencia: {testResult.latency_ms} ms</span>
                  )}
                  {testResult.is_reachable && (
                    <>
                    {testResult.vdom_mode === 'multi-vdom' ? (
                      <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-800 px-2 py-0.5 rounded-md font-semibold dark:bg-purple-950/50 dark:text-accent">
                        <Layers className="w-3 h-3" /> Modo particionado (Multi-VDOM)
                      </span>
                    ) : testResult.vdom_mode === 'standalone' ? (
                      <span className="inline-flex items-center gap-1 bg-muted text-foreground px-2 py-0.5 rounded-md font-semibold">
                        <HardDrive className="w-3 h-3" /> Modo normal (sin particiones)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md font-semibold">
                        <HardDrive className="w-3 h-3" /> Modo no determinado
                      </span>
                    )}
                    </>
                  )}
                </div>
              </div>
              {testResult.serial_number && testResult.serial_number !== 'Unknown' && (
                <span className="font-mono text-[11px] bg-surface/80 px-2 py-1 rounded-md border border-emerald-300">
                  SN: {testResult.serial_number}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-foreground mb-1">
                Nombre Descriptivo *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Nombre descriptivo del firewall"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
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
                    : canTestConnection
                    ? 'Auto-detectar (Test)'
                    : formData.fortios_version
                }
                className={`w-full text-xs px-3 py-2 border rounded-lg font-medium transition-all ${
                  detectedVersionLabel
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold'
                    : 'bg-muted text-secondary border-ui'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-foreground mb-1">
                Host / IP / FQDN *
              </label>
              <input
                type="text"
                required
                value={formData.host}
                onChange={(e) => updateConnectionDetails({ host: e.target.value })}
                placeholder="IP o FQDN del firewall"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">Puerto HTTPS *</label>
              <input
                type="number"
                required
                value={formData.port}
                onChange={(e) => updateConnectionDetails({ port: Number(e.target.value) })}
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">
              REST API Token *
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                required
                value={formData.api_token}
                onChange={(e) => updateConnectionDetails({ api_token: e.target.value })}
                placeholder="Pegar token global generado en FortiOS Admin"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all font-mono"
              />
              {canTestConnection && (
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={
                    testingConnection ||
                    !formData.host.trim() ||
                    !formData.api_token.trim()
                  }
                  className="px-4 py-2 text-xs font-medium bg-brand text-white hover:bg-brand-hover rounded-lg border border-brand-hover transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {testingConnection && <LoaderCircle className="w-3.5 h-3.5 animate-spin" />}
                  {testingConnection ? 'Probando...' : 'Probar Conectividad'}
                </button>
              )}
            </div>
            {!canTestConnection && (
              <p className="mt-1 text-xs text-rose-700">
                No tienes permiso para hacer una prueba previa; el sistema verificará la conectividad durante el registro.
              </p>
            )}
          </div>

          <div className="p-4 bg-canvas border border-ui rounded-xl space-y-2">
            <label className="block text-xs font-medium text-foreground">
              Cliente asociado (opcional)
            </label>
            <select
              value={formData.client_id || ''}
              onChange={(e) =>
                setFormData({ ...formData, client_id: e.target.value || null })
              }
              className="w-full text-sm px-3 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand bg-surface"
            >
              <option value="">Sin asignación de cliente</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.tax_id ? `(${c.tax_id})` : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-secondary italic">
              La prueba descubre las VDOMs e interfaces. Se guardarán antes del primer
              snapshot de hardening al registrar el dispositivo.
            </p>
          </div>

          {testResult?.is_reachable && (
            <DeviceHardwareDetails device={testResult} pendingRegistration />
          )}

          <div className="pt-4 border-t border-ui flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              title="La conectividad se verificará durante el registro."
              className="px-4 py-2 text-xs font-medium bg-brand text-white hover:bg-brand-hover rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center gap-2"
            >
              {hasSuccessfulConnectivityTest && <CheckCircle2 className="w-4 h-4" />}
              {loading ? 'Guardando...' : 'Guardar Dispositivo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateDeviceModal;