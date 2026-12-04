import React, { useRef, useState } from 'react';
import { CheckCircle2, FileUp, HardDrive, Layers, LoaderCircle, X } from 'lucide-react';
import type { ConfigFileInspection } from '../device.types';
import { isConfigFileName } from '../deviceEndpoint';

const formatSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export interface ConfigFileDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  onInvalidFile: (message: string) => void;
  disabled?: boolean;
  inspection?: ConfigFileInspection | null;
  isInspecting?: boolean;
}

/** Selector drag-and-drop de backups FortiOS (.conf) con el resumen de lo detectado. */
export const ConfigFileDropzone: React.FC<ConfigFileDropzoneProps> = ({
  file,
  onFileChange,
  onInvalidFile,
  disabled = false,
  inspection = null,
  isInspecting = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const chooseFile = (candidate?: File) => {
    if (!candidate) return;
    if (!isConfigFileName(candidate.name)) {
      onFileChange(null);
      onInvalidFile('Formato no válido: selecciona un backup de FortiOS con extensión .conf.');
      return;
    }
    if (candidate.size === 0) {
      onFileChange(null);
      onInvalidFile('El archivo seleccionado está vacío.');
      return;
    }
    onFileChange(candidate);
  };

  return (
    <div>
      <span className="block text-xs font-medium text-foreground mb-1">
        Archivo de configuración FortiOS (.conf) *
      </span>
      <input
        ref={fileInputRef}
        data-testid="config-file-input"
        type="file"
        accept=".conf"
        className="sr-only"
        onChange={(event) => {
          chooseFile(event.target.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
      <button
        type="button"
        data-testid="config-dropzone"
        disabled={disabled}
        onClick={() => fileInputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          chooseFile(event.dataTransfer.files[0]);
        }}
        className={`w-full rounded-xl border-2 border-dashed px-5 py-5 text-left transition-colors disabled:opacity-60 cursor-pointer ${
          isDragging
            ? 'border-brand bg-brand/5'
            : 'border-ui bg-canvas hover:border-brand/20 hover:bg-brand/5'
        }`}
      >
        <span className="flex items-center gap-3">
          <span className="rounded-lg bg-blue-100 p-2 text-blue-700">
            <FileUp className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-foreground">
              Arrastra aquí el backup .conf o selecciónalo
            </span>
            <span className="mt-1 block text-xs text-secondary">
              Se detectan serial, modelo, versión de FortiOS y VDOMs automáticamente.
            </span>
          </span>
        </span>
      </button>
      {file && (
        <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="truncate font-medium">{file.name}</span>
              <span className="shrink-0 text-emerald-700">{formatSize(file.size)}</span>
            </span>
            <button
              type="button"
              onClick={() => onFileChange(null)}
              disabled={disabled}
              aria-label="Quitar archivo"
              className="rounded p-1 text-secondary hover:bg-surface hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {isInspecting && (
            <p className="flex items-center gap-2 text-emerald-800" data-testid="config-inspecting">
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              Analizando backup...
            </p>
          )}
          {inspection && !isInspecting && (
            <div className="flex flex-wrap gap-2" data-testid="config-inspection">
              {inspection.serial_number && (
                <span
                  data-testid="config-detected-serial"
                  className="bg-surface px-2 py-0.5 rounded-md border border-emerald-200 font-mono"
                >
                  Serial detectado: {inspection.serial_number}
                </span>
              )}
              <span className="bg-surface px-2 py-0.5 rounded-md border border-emerald-200 font-mono">
                {inspection.model} · FortiOS v{inspection.firmware_version}
              </span>
              <span className="inline-flex items-center gap-1 bg-surface px-2 py-0.5 rounded-md border border-emerald-200">
                {inspection.vdom_enabled ? (
                  <Layers className="w-3 h-3 text-purple-600 dark:text-accent" />
                ) : (
                  <HardDrive className="w-3 h-3 text-secondary" />
                )}
                {inspection.vdom_enabled
                  ? `${inspection.partition_names.length} VDOM(s): ${inspection.partition_names.join(', ')}`
                  : 'Sin particiones (standalone)'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ConfigFileDropzone;
