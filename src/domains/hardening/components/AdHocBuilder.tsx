// src/domains/hardening/components/AdHocBuilder.tsx

import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { RuleCatalogItem, AuditReport, ExportFormat } from '../hardening.types';
import { ExecutionType } from '../hardening.types';
import { useHardening } from '../useHardening';
import {
  buildAuditReportExportPayload,
  buildFullDeviceExportPayload,
  buildFullDeviceScopeExportPayload,
} from '../auditExport';
import { hardeningService } from '../hardeningService';
import { deviceService } from '../../devices/deviceService';
import type { DeviceResponse, DevicePartition } from '../../devices/device.types';
import { RefreshCw, Layers, Globe, Cpu } from 'lucide-react';

import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { resultScopeButtonClass } from '../utils/hardeningUI';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';
import { AdHocRulePicker } from '../shared/AdHocRulePicker';
import {
  filterAdHocRules,
  isAdHocRuleSelectionEnabled,
  selectApplicableAdHocRules,
} from '../utils/adHocRules';

interface AdHocBuilderProps {
  catalogRules?: RuleCatalogItem[];
  devices?: DeviceResponse[];
}

const GLOBAL_SCOPE_VALUE = '__GLOBAL__';
const FULL_SCOPE_VALUE = '__FULL_DEVICE__';

export const AdHocBuilder: React.FC<AdHocBuilderProps> = ({
  catalogRules = [],
  devices = [],
}) => {
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [selectedPartition, setSelectedPartition] = useState<string>('');
  const [devicePartitions, setDevicePartitions] = useState<DevicePartition[]>([]);
  const [loadingPartitions, setLoadingPartitions] = useState<boolean>(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedRules, setSelectedRules] = useState<RuleCatalogItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [report, setReport] = useState<AuditReport | null>(null);
  const [localLoading, setLocalLoading] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Tab activo: 'CONSOLIDATED', 'GLOBAL', o el ID de una partición.
  const [activeReportTab, setActiveReportTab] = useState<string>('CONSOLIDATED');

  const {
    executeDeviceAudit,
    executePartitionAudit,
    executeFullDeviceAudit,
    fullReport,
    exportAuditReportData,
    exporting,
    loading: hookLoading,
    error: hookError,
  } = useHardening(undefined, { loadInitialData: false, catalogRules });

  const loading = localLoading || hookLoading;

  const currentDeviceObj = useMemo(
    () => devices.find((d) => d.id === selectedDevice),
    [devices, selectedDevice]
  );
  const selectedDeviceHasVdom = currentDeviceObj?.has_vdom_enabled;
  const deviceOperationActive =
    !selectedFile &&
    Boolean(currentDeviceObj?.active_operation || currentDeviceObj?.is_live_audit_running);

  const rulesReady = isAdHocRuleSelectionEnabled({
    selectedDeviceId: selectedDevice,
    deviceFound: !!currentDeviceObj,
    hasVdom: !!currentDeviceObj?.has_vdom_enabled,
    loadingPartitions,
    selectedPartition,
    hasBackupFile: !!selectedFile,
  });

  const availableAdHocRules = useMemo(() => {
    if (selectedFile && !selectedDevice) return catalogRules;
    if (!selectedDevice || !currentDeviceObj) return [];
    const scope =
      selectedPartition === FULL_SCOPE_VALUE
        ? 'FULL_DEVICE'
        : !selectedPartition || selectedPartition === GLOBAL_SCOPE_VALUE
          ? 'GLOBAL'
          : 'VDOM';
    return filterAdHocRules(catalogRules, scope, currentDeviceObj.fortios_version);
  }, [catalogRules, currentDeviceObj, selectedDevice, selectedFile, selectedPartition]);

  const selectedAdHocRules = useMemo(() => {
    return selectApplicableAdHocRules(selectedRules, availableAdHocRules);
  }, [availableAdHocRules, selectedRules]);

  useEffect(() => {
    if (!selectedDevice || !selectedDeviceHasVdom) return;

    let cancelled = false;
    deviceService
      .getDevicePartitions(selectedDevice, 'vdom')
      .then((partitions) => {
        if (cancelled) return;
        setDevicePartitions(partitions);
        setSelectedPartition(FULL_SCOPE_VALUE);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error al cargar particiones para Ad-hoc:', err);
        setLocalError('No se pudieron recuperar las particiones del firewall seleccionado.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPartitions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDevice, selectedDeviceHasVdom]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setSelectedDevice('');
      setSelectedPartition('');
      setSelectedRules([]);
      setDevicePartitions([]);
      setLoadingPartitions(false);
      setReport(null);
      setLocalError(null);
    }
  };

  const handleDeviceChange = (deviceId: string) => {
    const device = devices.find((item) => item.id === deviceId);
    setSelectedDevice(deviceId);
    setSelectedPartition(
      device?.has_vdom_enabled ? '' : deviceId ? GLOBAL_SCOPE_VALUE : ''
    );
    setDevicePartitions([]);
    setLoadingPartitions(!!device?.has_vdom_enabled);
    setSelectedRules([]);
    setReport(null);
    setLocalError(null);
    if (deviceId) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setSelectedRules([]);
    setReport(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRunAdHocAudit = async () => {
    if ((!selectedDevice && !selectedFile) || selectedAdHocRules.length === 0) return;
    setLocalError(null);
    setActiveReportTab('CONSOLIDATED');

    const ruleIds = selectedAdHocRules.map((r) => r.id);
    const activeStandard = selectedAdHocRules[0]?.standard || 'CIS';

    try {
      if (selectedFile) {
        setLocalLoading(true);
        const data = await hardeningService.auditBackupFile(
          selectedFile,
          undefined,
          activeStandard,
          undefined,
          false,
          ruleIds
        );

        const normalizedReport: AuditReport = {
          id: `backup-${Date.now()}`,
          device_id: selectedFile.name,
          partition_id: data.device_info.scope_evaluated === 'VDOM'
            ? data.device_info.vdom_evaluated : null,
          partition_name: data.device_info.scope_evaluated === 'VDOM'
            ? data.device_info.vdom_evaluated : null,
          execution_type: ExecutionType.CUSTOM_ADHOC,
          score: data.score,
          total_passed: data.total_passed,
          total_partial: data.total_partial,
          total_failed: data.total_failed,
          total_not_applicable: data.total_not_applicable,
          executed_at: new Date().toISOString(),
          findings: data.findings,
        };

        setReport(normalizedReport);
      } else {
        if (selectedPartition === FULL_SCOPE_VALUE) {
          const fullRes = await executeFullDeviceAudit({
            device_id: selectedDevice,
            include_partition_ids: devicePartitions.map((partition) => partition.id),
            execution_type: ExecutionType.CUSTOM_ADHOC,
            adhoc_rule_ids: ruleIds,
            standard: activeStandard,
          });
          setReport(fullRes.global_chassis_report);
        } else if (selectedPartition === GLOBAL_SCOPE_VALUE || !selectedPartition) {
          const devRes = await executeDeviceAudit({
            device_id: selectedDevice,
            execution_type: ExecutionType.CUSTOM_ADHOC,
            adhoc_rule_ids: ruleIds,
            standard: activeStandard,
          });
          setReport(devRes);
        } else {
          const partitionRes = await executePartitionAudit({
            partition_id: selectedPartition,
            execution_type: ExecutionType.CUSTOM_ADHOC,
            adhoc_rule_ids: ruleIds,
            standard: activeStandard,
          });
          setReport(partitionRes);
        }
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string | { msg?: string }[] } }; message?: string };
      const detail = errorObj.response?.data?.detail;
      const msg =
        typeof detail === 'string'
          ? detail
          : Array.isArray(detail)
          ? detail[0]?.msg
          : errorObj.message;
      setLocalError(msg || 'Error al ejecutar auditoría Ad-hoc');
    } finally {
      setLocalLoading(false);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (!report?.id || report.id.startsWith('backup-')) return;
    try {
      if (fullReport && selectedPartition === FULL_SCOPE_VALUE) {
        await exportAuditReportData(
          activeReportTab === 'CONSOLIDATED'
            ? buildFullDeviceExportPayload(fullReport)
            : buildFullDeviceScopeExportPayload(fullReport, activeReportTab),
          format
        );
        return;
      }

      await exportAuditReportData(buildAuditReportExportPayload(report), format);
    } catch (err) {
      console.error('Error al exportar reporte:', err);
    }
  };

  // Construcción del reporte activo para Ad-hoc
  const { displayedReport, currentPartitionName } = useMemo(() => {
    if (!fullReport || selectedFile || selectedPartition !== FULL_SCOPE_VALUE) {
      return { displayedReport: report, currentPartitionName: report?.partition_name ?? undefined };
    }

    if (activeReportTab === 'CONSOLIDATED') {
      const allFindings = [
        ...fullReport.global_chassis_report.findings,
        ...fullReport.partition_reports.flatMap((partition) =>
          partition.findings.map((finding) => ({ ...finding, partition_name: partition.partition_name }))
        ),
      ];

      const totalPassed =
        fullReport.global_chassis_report.total_passed +
        fullReport.partition_reports.reduce((acc, partition) => acc + partition.total_passed, 0);

      const totalPartial =
        fullReport.global_chassis_report.total_partial +
        fullReport.partition_reports.reduce((acc, partition) => acc + partition.total_partial, 0);

      const totalFailed =
        fullReport.global_chassis_report.total_failed +
        fullReport.partition_reports.reduce((acc, partition) => acc + partition.total_failed, 0);

      const totalNA =
        fullReport.global_chassis_report.total_not_applicable +
        fullReport.partition_reports.reduce((acc, partition) => acc + partition.total_not_applicable, 0);

      const consolidatedReport: AuditReport = {
        id: fullReport.id,
        device_id: fullReport.device_id,
        partition_id: undefined,
        execution_type: fullReport.execution_type,
        profile_id: fullReport.profile_id,
        firmware_version_evaluated: fullReport.firmware_version_evaluated,
        score: fullReport.overall_score,
        total_passed: totalPassed,
        total_partial: totalPartial,
        total_failed: totalFailed,
        total_not_applicable: totalNA,
        executed_at: fullReport.executed_at,
        findings: allFindings,
      };

      return { displayedReport: consolidatedReport, currentPartitionName: undefined };
    }

    if (activeReportTab === 'GLOBAL') {
      return {
        displayedReport: fullReport.global_chassis_report,
        currentPartitionName: undefined,
      };
    }

    const currentPartition = fullReport.partition_reports.find(
      (partition) => partition.partition_id === activeReportTab
    );
    if (!currentPartition) {
      return {
        displayedReport: fullReport.global_chassis_report,
        currentPartitionName: undefined,
      };
    }

    const partitionReport: AuditReport = {
      id: currentPartition.report_id,
      device_id: fullReport.device_id,
      partition_id: currentPartition.partition_id,
      execution_type: fullReport.execution_type,
      profile_id: fullReport.profile_id,
      firmware_version_evaluated: fullReport.firmware_version_evaluated,
      score: currentPartition.score,
      total_passed: currentPartition.total_passed,
      total_partial: currentPartition.total_partial,
      total_failed: currentPartition.total_failed,
      total_not_applicable: currentPartition.total_not_applicable,
      executed_at: fullReport.executed_at,
      findings: currentPartition.findings,
    };

    return {
      displayedReport: partitionReport,
      currentPartitionName: currentPartition.partition_name,
    };
  }, [fullReport, report, selectedFile, selectedPartition, activeReportTab]);

  const activeError = localError || hookError;

  return (
    <div className="space-y-6">
      {/* Barra de Control y Configuración Ad-hoc */}
      <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm flex flex-col lg:flex-row gap-4 items-end justify-between">
        <div className="w-full lg:w-3/4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
          {/* Selector de Dispositivo */}
          <div>
            <label className="block text-xs font-semibold text-foreground uppercase mb-1">
              Dispositivo Firewall
            </label>
            <select
              value={selectedDevice}
              onChange={(e) => handleDeviceChange(e.target.value)}
              disabled={!!selectedFile}
              className="w-full p-2.5 bg-muted border border-ui rounded-lg text-sm text-foreground focus:ring-2 focus:ring-brand focus:outline-none disabled:bg-muted disabled:text-secondary"
            >
              <option value="">-- Seleccionar Equipo --</option>
              {devices.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.name} ({dev.host}) {dev.has_vdom_enabled ? '• [Particionado]' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Selector de ámbito y partición */}
          <div>
            <label className="block text-xs font-semibold text-foreground uppercase mb-1 flex items-center justify-between">
              <span>Ámbito / Partición</span>
              {loadingPartitions && <RefreshCw className="w-3 h-3 animate-spin text-purple-600 dark:text-accent" />}
            </label>

            {currentDeviceObj?.has_vdom_enabled && !selectedFile ? (
              <select
                value={selectedPartition}
                disabled={loadingPartitions}
                onChange={(e) => {
                  setSelectedRules([]);
                  setSelectedPartition(e.target.value);
                }}
                className="w-full p-2.5 bg-purple-50/50 border border-purple-200 rounded-lg text-sm text-foreground focus:ring-2 focus:ring-purple-500 focus:outline-none font-medium"
              >
                <option value={FULL_SCOPE_VALUE}>
                  Dispositivo Completo (Chasis + Particiones VDOM)
                </option>
                <option value={GLOBAL_SCOPE_VALUE}>
                  Sistema Maestro / Global (Scope GLOBAL)
                </option>
                <optgroup label="Particiones VDOM">
                  {devicePartitions.map((partition) => (
                    <option key={partition.id} value={partition.id}>
                      {partition.name} {partition.is_root ? '• [Principal]' : ''}
                    </option>
                  ))}
                </optgroup>
              </select>
            ) : (
              <div className="w-full p-2.5 bg-muted border border-ui rounded-lg text-xs text-secondary flex items-center gap-1.5 cursor-not-allowed">
                {selectedFile ? (
                  <>
                    <Layers className="w-3.5 h-3.5 text-secondary" />
                    <span>Modo Archivo Offline</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5 text-brand" />
                    <span className="text-foreground font-medium">Monolítico (Scope GLOBAL)</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Selector de Archivo de Backup */}
          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".conf,.txt"
              onChange={handleFileChange}
              className="hidden"
            />

            {!selectedFile ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-4 py-2.5 border border-ui hover:border-brand/20 bg-canvas hover:bg-brand/5 text-foreground hover:text-brand-hover text-sm font-medium rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span>Cargar Backup (.conf)</span>
              </button>
            ) : (
              <div className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-brand/5 border border-brand/20">
                <span className="text-xs font-medium text-brand truncate max-w-[140px]">
                  📄 {selectedFile.name}
                </span>
                <button
                  type="button"
                  onClick={handleClearFile}
                  className="text-xs text-secondary hover:text-red-600 font-medium px-1 cursor-pointer"
                  title="Quitar archivo"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        </div>

        {currentDeviceObj?.is_live_audit_running && !selectedFile && (
          <p
            role="status"
            className="border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
          >
            Auditoría en vivo en curso para este dispositivo.
          </p>
        )}

        {/* Botón de Ejecución Ad-hoc */}
        <button
          onClick={handleRunAdHocAudit}
          disabled={
            (!selectedDevice && !selectedFile) ||
            selectedAdHocRules.length === 0 ||
            loading ||
            deviceOperationActive
          }
          className="w-full lg:w-auto px-6 py-2.5 bg-brand hover:bg-brand-hover text-white font-medium text-sm rounded-lg transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
        >
          {loading ? (
            <span>Evaluando...</span>
          ) : (
            <>
              <span>Ejecutar Ad-hoc</span>
              <span className="text-xs font-bold">
                {selectedAdHocRules.length}
              </span>
            </>
          )}
        </button>
      </div>

      {activeError && (
        <div role="alert" className="p-4 bg-red-50 text-red-700 text-sm border border-red-200 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {activeError}
        </div>
      )}
      {/* Grid del Selector de Reglas Modularizado */}
      <AdHocRulePicker
        catalogRules={availableAdHocRules}
        selectedRules={selectedAdHocRules}
        enabled={rulesReady}
        onAddRule={(rule) => setSelectedRules((prev) => [...prev, rule])}
        onRemoveRule={(rule) =>
          setSelectedRules((prev) =>
            prev.filter((r) => r.id !== rule.id)
          )
        }
      />

      {/* Resultados de la Auditoría Ad-hoc Reutilizados */}
      {displayedReport && (
        <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm space-y-6 mt-8 font-sans">
          {/* Navegación por pestañas si fue auditoría integral en vivo */}
          {fullReport && !selectedFile && selectedPartition === FULL_SCOPE_VALUE && fullReport.partition_reports.length > 0 && (
            <div className="border-b border-ui pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-bold text-secondary tracking-wider">
                    Score Consolidado Ad-hoc:
                  </span>
                  <span className="text-xs font-bold text-brand dark:text-accent">
                    {fullReport.overall_score}%
                  </span>
                </div>
                <span className="text-xs text-secondary">
                  {fullReport.partition_reports.length} particiones evaluadas + Chasis Maestro
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveReportTab('CONSOLIDATED')}
                  aria-pressed={activeReportTab === 'CONSOLIDATED'}
                  className={resultScopeButtonClass(activeReportTab === 'CONSOLIDATED')}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Visión General Consolidada <span className="dark:text-accent">({fullReport.overall_score}%)</span>
                </button>

                <button
                  onClick={() => setActiveReportTab('GLOBAL')}
                  aria-pressed={activeReportTab === 'GLOBAL'}
                  className={resultScopeButtonClass(activeReportTab === 'GLOBAL')}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Chasis Maestro ({fullReport.global_chassis_report.score}%)
                </button>

                {fullReport.partition_reports.map((partition) => (
                  <React.Fragment key={partition.partition_id}>
                    {activeReportTab !== 'GLOBAL' && (
                      <span className="sr-only">VDOM · {partition.partition_name}</span>
                    )}
                    <button
                    key={partition.partition_id}
                    onClick={() => setActiveReportTab(partition.partition_id)}
                    aria-pressed={activeReportTab === partition.partition_id}
                    className={resultScopeButtonClass(activeReportTab === partition.partition_id, true)}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{partition.partition_name}</span>
                    <span>({partition.score}%)</span>
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          <AuditResultsFilterProvider key={displayedReport.id}>
            <AuditSummaryMetrics
              report={displayedReport}
              exporting={exporting}
              onExport={handleExport}
              partitionName={currentPartitionName}
            />
            <AuditFindingsTable
              findings={displayedReport.findings}
              partitionName={currentPartitionName}
              catalogRules={catalogRules}
            />
          </AuditResultsFilterProvider>
        </div>
      )}
    </div>
  );
};