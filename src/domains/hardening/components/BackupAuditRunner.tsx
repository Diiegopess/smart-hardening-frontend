// src/domains/hardening/components/BackupAuditRunner.tsx

import React, { useCallback, useRef, useState, useMemo } from 'react';
import type {
  HardeningProfile,
  BackupAuditResponse,
  RuleCatalogItem,
  AuditReport,
  ExportFormat,
  Finding,
} from '../hardening.types';
import { ExecutionType } from '../hardening.types';
import { hardeningService } from '../hardeningService';
import { buildBackupExportPayload } from '../auditExport';
import { parseApiError } from '../../../shared/utils/errorHandler';
import { enrichFindings as enrichFindingList } from '../utils/enrichFindings';
import { buildRuleLookup } from '../utils/ruleOrdering';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  FileUp,
  Globe,
  Layers,
  LoaderCircle,
  X,
} from 'lucide-react';

import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { resultScopeButtonClass } from '../utils/hardeningUI';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';

interface BackupAuditRunnerProps {
  profiles: HardeningProfile[];
  catalogRules?: RuleCatalogItem[];
}

export const BackupAuditRunner: React.FC<BackupAuditRunnerProps> = ({
  profiles = [],
  catalogRules = [],
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Pestaña activa para navegar reportes Multi-VDOM en backups
  const [activeReportTab, setActiveReportTab] = useState<string>('CONSOLIDATED');

  const [result, setResult] = useState<BackupAuditResponse | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ruleLookup = useMemo(() => buildRuleLookup(catalogRules), [catalogRules]);
  const enrichFindingsList = useCallback(
    (findings: Finding[]) => enrichFindingList(findings, ruleLookup),
    [ruleLookup],
  );

  const chooseFile = (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.conf')) {
      setError('Selecciona un archivo de configuración con extensión .conf.');
      setSelectedFile(null);
      setResult(null);
      return;
    }
    setSelectedFile(file);
    setError(null);
    setResult(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    chooseFile(e.target.files?.[0]);
    e.currentTarget.value = '';
  };

  const handleRunBackupAudit = async () => {
    if (!selectedFile) return;
    setLoading(true);
    setError(null);
    setActiveReportTab('CONSOLIDATED');

    const profileObj = profiles.find((p) => p.id === selectedProfile);

    try {
      // Se delega la detección automática de VDOMs o ámbito Global al backend
      const data = await hardeningService.auditBackupFile(
        selectedFile,
        selectedProfile || undefined,
        profileObj?.standard || undefined,
        undefined,
        false
      );

      // Enriquecer hallazgos con el catálogo de reglas
      setResult({
        ...data,
        findings: enrichFindingsList(data.findings),
        global_report: data.global_report
          ? {
              ...data.global_report,
              findings: enrichFindingsList(data.global_report.findings),
            }
          : null,
        vdom_reports: (data.vdom_reports || []).map((vr) => ({
          ...vr,
          findings: enrichFindingsList(vr.findings),
        })),
      });
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message || 'Error al procesar el archivo de backup');
    } finally {
      setLoading(false);
    }
  };

  // Construcción del reporte visible según la pestaña activa
  const { displayedReport, currentVdomName } = useMemo(() => {
    if (!result) return { displayedReport: null, currentVdomName: undefined };

    const isFullBackup =
      result.vdom_reports && result.vdom_reports.length > 0 && !!result.global_report;

    // Caso 1: Desglose de múltiples particiones
    if (isFullBackup) {
      if (activeReportTab === 'GLOBAL' && result.global_report) {
        const globalReport: AuditReport = {
          id: `backup-global-${selectedFile?.name}`,
          device_id: result.device_info.model,
          execution_type: ExecutionType.FULL_STANDARD,
          score: result.global_report.score,
          total_passed: result.global_report.total_passed,
          total_partial: result.global_report.total_partial ?? 0,
          total_failed: result.global_report.total_failed,
          total_not_applicable: result.global_report.total_not_applicable,
          executed_at: new Date().toISOString(),
          findings: result.global_report.findings,
        };
        return { displayedReport: globalReport, currentVdomName: undefined };
      }

      if (activeReportTab !== 'CONSOLIDATED') {
        const vdom = result.vdom_reports?.find((v) => v.vdom_name === activeReportTab);
        if (vdom) {
          const vdomReport: AuditReport = {
            id: `backup-${vdom.vdom_name}-${selectedFile?.name}`,
            device_id: result.device_info.model,
            partition_id: vdom.vdom_name,
            execution_type: ExecutionType.FULL_STANDARD,
            score: vdom.score,
            total_passed: vdom.total_passed,
            total_partial: vdom.total_partial ?? 0,
            total_failed: vdom.total_failed,
            total_not_applicable: vdom.total_not_applicable,
            executed_at: new Date().toISOString(),
            findings: vdom.findings,
          };
          return { displayedReport: vdomReport, currentVdomName: vdom.vdom_name };
        }
      }
    }

    // Caso 2: Consolidado (o archivo monolítico estándar)
    const consolidatedReport: AuditReport = {
      id: `offline-${selectedFile?.name || 'backup'}`,
      device_id: result.device_info.model,
      partition_id: result.device_info.scope_evaluated === 'VDOM'
        ? result.device_info.vdom_evaluated : null,
      partition_name: result.device_info.scope_evaluated === 'VDOM'
        ? result.device_info.vdom_evaluated : null,
      execution_type: ExecutionType.FULL_STANDARD,
      score: result.overall_score ?? result.score,
      total_passed: result.total_passed,
      total_partial: result.total_partial,
      total_failed: result.total_failed,
      total_not_applicable: result.total_not_applicable,
      executed_at: new Date().toISOString(),
      findings: result.findings,
    };

    return { displayedReport: consolidatedReport, currentVdomName: consolidatedReport.partition_name ?? undefined };
  }, [result, activeReportTab, selectedFile]);

  const handleExport = async (format: ExportFormat) => {
    if (!result || !displayedReport || !selectedFile) return;
    setExporting(true);
    setError(null);

    try {
      const isConsolidatedFullBackup =
        activeReportTab === 'CONSOLIDATED' &&
        Boolean(result.global_report && result.vdom_reports?.length);
      const payload = isConsolidatedFullBackup
        ? buildBackupExportPayload(
            result,
            selectedFile.name,
            ExecutionType.FULL_STANDARD,
            selectedProfile || undefined
          )
        : {
            id: `backup_${Date.now()}`,
            device_name: result.device_info.model || selectedFile.name,
            execution_type: ExecutionType.FULL_STANDARD,
            profile_id: selectedProfile || undefined,
            score: displayedReport.score,
            total_passed: displayedReport.total_passed,
            total_partial: displayedReport.total_partial ?? 0,
            total_failed: displayedReport.total_failed,
            total_not_applicable: displayedReport.total_not_applicable,
            executed_at: displayedReport.executed_at,
            findings: displayedReport.findings,
          };
      const blob = await hardeningService.exportReportData(payload, format);
      hardeningService.saveReportBlob(blob, payload.id, format);
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message || 'Error al exportar la evaluación');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Panel Superior: Carga limpia de archivo y Perfil */}
      <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm flex flex-col md:flex-row gap-4 items-end justify-between">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full md:w-3/4">
          {/* Archivo */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-foreground uppercase mb-1">
              Archivo de Configuración FortiOS (.conf)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".conf"
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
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
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className={`w-full border-2 border-dashed px-5 py-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                isDragging
                  ? 'border-brand bg-brand/5'
                  : 'border-ui bg-canvas hover:border-brand/20 hover:bg-brand/5'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="bg-brand/10 p-2 text-brand">
                  <FileUp className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    Arrastra aquí el archivo .conf o selecciónalo
                  </span>
                  <span className="mt-1 block text-xs text-secondary">
                    El archivo se evalúa en memoria. No se guardan el archivo ni los resultados en la base de datos.
                  </span>
                </span>
              </span>
            </button>
            {selectedFile && (
              <div className="mt-2 flex items-center justify-between gap-3 border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                <span className="flex min-w-0 items-center gap-2 text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate font-medium">{selectedFile.name}</span>
                  <span className="shrink-0 text-emerald-700">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setResult(null);
                  }}
                  disabled={loading}
                  aria-label="Quitar archivo"
                  className="p-1 text-secondary hover:bg-surface hover:text-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Perfil */}
          <div>
            <label className="block text-xs font-semibold text-foreground uppercase mb-1">
              Perfil de Hardening (Opcional)
            </label>
            <select
              value={selectedProfile}
              onChange={(e) => setSelectedProfile(e.target.value)}
              className="w-full p-2.5 bg-muted border border-ui rounded-lg text-sm text-foreground focus:ring-2 focus:ring-brand focus:outline-none"
            >
              <option value="">-- Catálogo Estándar Completo --</option>
              {profiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name} ({prof.standard})
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={handleRunBackupAudit}
          disabled={!selectedFile || loading}
          className="w-full md:w-auto px-6 py-2.5 bg-brand hover:bg-brand-hover text-white font-medium text-sm rounded-lg transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
        >
          {loading ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" />
              <span>Evaluando en memoria...</span>
            </>
          ) : (
            <span>Auditar Archivo</span>
          )}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {loading && (
        <div
          role="status"
          className="flex items-center gap-3 border border-brand/20 bg-brand/5 p-4 text-sm text-brand"
        >
          <LoaderCircle className="h-5 w-5 animate-spin text-brand" />
          El backend está analizando el archivo en memoria. No cierres esta vista.
        </div>
      )}

      {/* Resultados de la Auditoría Offline */}
      {result && displayedReport && (
        <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm space-y-6 font-sans">
          {/* Banner con Metadatos del Firewall detectado */}
          <div className="pb-4 border-b border-ui flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-xs font-semibold text-secondary mr-1 uppercase">Firewall Detectado:</span>
            <span className="text-xs text-foreground font-mono">
              Modelo: <b>{result.device_info.model}</b>
            </span>
            <span className="text-xs text-foreground font-mono">
              FortiOS: <b>{result.device_info.firmware_version}</b>
            </span>
            {result.device_info.build && (
              <span className="text-xs text-foreground font-mono">
                Build: {result.device_info.build}
              </span>
            )}
            <span className="text-xs text-foreground font-mono">
              VDOMs: {result.device_info.vdom_enabled ? 'Habilitado' : 'Deshabilitado'}
            </span>
            <span
              className={`text-xs font-mono font-bold ${
                result.device_info.scope_evaluated === 'FULL_BACKUP'
                  ? 'text-brand'
                  : result.device_info.scope_evaluated === 'GLOBAL'
                  ? 'text-brand'
                  : 'text-purple-700 dark:text-accent'
              }`}
            >
              Ámbito Auditado: {result.device_info.scope_evaluated} ({result.device_info.vdom_evaluated})
            </span>
          </div>

          {/* Métricas y Puntuación Reutilizadas */}
          <AuditResultsFilterProvider key={displayedReport.id}>
            <AuditSummaryMetrics
              report={displayedReport}
              exporting={exporting}
              onExport={handleExport}
              allowLocalExport
              partitionName={currentVdomName}
              scopeMode={
                result.device_info.scope_evaluated === 'GLOBAL'
                  ? 'GLOBAL'
                  : result.device_info.scope_evaluated === 'VDOM'
                  ? 'PARTITION'
                  : activeReportTab === 'CONSOLIDATED'
                  ? 'CONSOLIDATED'
                  : activeReportTab === 'GLOBAL'
                  ? 'GLOBAL'
                  : 'PARTITION'
              }
            >
              {/* Pestañas de navegación para volcados Multi-VDOM */}
              {result.vdom_reports && result.vdom_reports.length > 0 && result.global_report && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setActiveReportTab('CONSOLIDATED')}
                    aria-pressed={activeReportTab === 'CONSOLIDATED'}
                    className={resultScopeButtonClass(activeReportTab === 'CONSOLIDATED')}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    Visión General Consolidada <span className="dark:text-accent">({result.overall_score ?? result.score}%)</span>
                  </button>

                  <button
                    onClick={() => setActiveReportTab('GLOBAL')}
                    aria-pressed={activeReportTab === 'GLOBAL'}
                    className={resultScopeButtonClass(activeReportTab === 'GLOBAL')}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Chasis Maestro ({result.global_report.score}%)
                  </button>

                  {activeReportTab !== 'GLOBAL' && result.vdom_reports.map((vr) => (
                    <button
                      key={vr.vdom_name}
                      onClick={() => setActiveReportTab(vr.vdom_name)}
                      aria-pressed={activeReportTab === vr.vdom_name}
                      className={resultScopeButtonClass(activeReportTab === vr.vdom_name, true)}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>VDOM: {vr.vdom_name}</span>
                      <span>({vr.score}%)</span>
                    </button>
                  ))}
                </div>
              )}
            </AuditSummaryMetrics>

            {/* Tabla de Hallazgos Interactiva Reutilizada */}
            <AuditFindingsTable
              findings={displayedReport.findings}
              partitionName={currentVdomName}
              catalogRules={catalogRules}
            />
          </AuditResultsFilterProvider>
        </div>
      )}
    </div>
  );
};