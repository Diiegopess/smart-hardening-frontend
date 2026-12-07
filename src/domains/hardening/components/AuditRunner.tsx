// src/domains/hardening/components/AuditRunner.tsx

import React, { useState, useMemo, useEffect } from 'react';
import { isAxiosError } from 'axios';
import {
  type HardeningProfile,
  type AuditReport,
  type RuleCatalogItem,
  type ExportFormat,
  ExecutionType,
} from '../hardening.types';
import { useHardening } from '../useHardening';
import {
  buildAuditReportExportPayload,
  buildFullDeviceExportPayload,
  buildFullDeviceScopeExportPayload,
} from '../auditExport';
import { deviceService } from '../../devices/deviceService';
import type { DeviceResponse, DevicePartition } from '../../devices/device.types';
import { RefreshCw, Globe, Layers, Cpu } from 'lucide-react';
import { parseApiError } from '../../../shared/utils/errorHandler';

import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { resultScopeButtonClass } from '../utils/hardeningUI';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';

interface AuditRunnerProps {
  profiles: HardeningProfile[];
  devices: DeviceResponse[];
  catalogRules?: RuleCatalogItem[];
}

const GLOBAL_SCOPE_VALUE = '__GLOBAL__';
const FULL_SCOPE_VALUE = '__FULL_DEVICE__';

export const AuditRunner: React.FC<AuditRunnerProps> = ({
  profiles = [],
  devices = [],
  catalogRules = [],
}) => {
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [selectedPartition, setSelectedPartition] = useState<string>('');
  const [selectedProfile, setSelectedProfile] = useState<string>('');

  const [devicePartitions, setDevicePartitions] = useState<DevicePartition[]>([]);
  const [loadingPartitions, setLoadingPartitions] = useState<boolean>(false);

  const [report, setReport] = useState<AuditReport | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [auditLockConflict, setAuditLockConflict] = useState(false);

  // Tab activo: 'CONSOLIDATED', 'GLOBAL', o el id de una partición.
  const [activeReportTab, setActiveReportTab] = useState<string>('CONSOLIDATED');

  const {
    executeDeviceAudit,
    executePartitionAudit,
    executeFullDeviceAudit,
    fullReport: hookFullReport,
    exportAuditReportData,
    exporting,
    loading,
    error: hookError,
  } = useHardening(undefined, { loadInitialData: false, catalogRules });

  // Evita mostrar el reporte integral de otro equipo tras cambiar la selección.
  const deviceFullReport = hookFullReport?.device_id === selectedDevice ? hookFullReport : null;
  const baseReport = report;

  const currentDeviceObj = useMemo(
    () => devices.find((d) => d.id === selectedDevice),
    [devices, selectedDevice]
  );
  const selectedDeviceHasVdom = currentDeviceObj?.has_vdom_enabled;

  useEffect(() => {
    let isCurrent = true;

    if (!selectedDevice || !selectedDeviceHasVdom) {
      return () => {
        isCurrent = false;
      };
    }

    deviceService
      .getDevicePartitions(selectedDevice, 'vdom')
      .then((partitions) => {
        if (isCurrent) {
          setDevicePartitions(partitions);
          setSelectedPartition(FULL_SCOPE_VALUE);
        }
      })
      .catch((err) => {
        if (isCurrent) {
          console.error('Error al cargar particiones:', err);
          setLocalError('No se pudieron recuperar las particiones del firewall seleccionado.');
        }
      })
      .finally(() => {
        if (isCurrent) setLoadingPartitions(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [selectedDevice, selectedDeviceHasVdom]);

  const handleRunProfileAudit = async () => {
    if (!selectedDevice || !selectedProfile) return;
    setLocalError(null);
    setAuditLockConflict(false);
    setActiveReportTab('CONSOLIDATED');

    const profileObj = profiles.find((p) => p.id === selectedProfile);
    const standard = profileObj?.standard || 'CIS';

    try {
      if (selectedPartition === FULL_SCOPE_VALUE) {
        const fullRes = await executeFullDeviceAudit({
          device_id: selectedDevice,
          profile_id: selectedProfile,
          include_partition_ids: devicePartitions.map((partition) => partition.id),
          standard,
          execution_type: ExecutionType.ASSIGNED_PROFILE,
        });
        setReport(fullRes.global_chassis_report);
      } else if (selectedPartition === GLOBAL_SCOPE_VALUE || !selectedPartition) {
        const devRes = await executeDeviceAudit({
          device_id: selectedDevice,
          profile_id: selectedProfile,
          standard,
          execution_type: ExecutionType.ASSIGNED_PROFILE,
        });
        setReport(devRes);
      } else {
        const partitionRes = await executePartitionAudit({
          partition_id: selectedPartition,
          profile_id: selectedProfile,
          standard,
          execution_type: ExecutionType.ASSIGNED_PROFILE,
        });
        setReport(partitionRes);
      }
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      const isConflict = isAxiosError(err) && err.response?.status === 409;
      setAuditLockConflict(isConflict);
      setLocalError(
        isConflict
          ? 'Ya existe una auditoría en vivo en curso para este dispositivo.'
          : parsed.message || 'Error al ejecutar la auditoría por perfil'
      );
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (!baseReport?.id) return;
    try {
      if (deviceFullReport && selectedPartition === FULL_SCOPE_VALUE) {
        await exportAuditReportData(
          activeReportTab === 'CONSOLIDATED'
            ? buildFullDeviceExportPayload(deviceFullReport)
            : buildFullDeviceScopeExportPayload(deviceFullReport, activeReportTab),
          format
        );
        return;
      }

      await exportAuditReportData(buildAuditReportExportPayload(baseReport), format);
    } catch (err) {
      console.error('Error al exportar reporte:', err);
    }
  };

  // Construcción del reporte y hallazgos según la pestaña activa
  const { displayedReport, currentPartitionName } = useMemo(() => {
    const fullReport = deviceFullReport;
    if (!fullReport || selectedPartition !== FULL_SCOPE_VALUE) {
      return {
        displayedReport: baseReport,
        currentPartitionName: baseReport?.partition_name ?? undefined,
      };
    }

    // Modo 1: Consolidado integral unificado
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

    // Modo 2: Chasis Maestro individual
    if (activeReportTab === 'GLOBAL') {
      return {
        displayedReport: fullReport.global_chassis_report,
        currentPartitionName: undefined,
      };
    }

    // Modo 3: partición individual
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
  }, [deviceFullReport, baseReport, selectedPartition, activeReportTab]);

  const activeError = localError || hookError;
  const deviceOperationActive = Boolean(
    currentDeviceObj?.active_operation || currentDeviceObj?.is_live_audit_running
  );
  const canRunAudit =
    Boolean(selectedDevice && selectedProfile) &&
    !loading &&
    !loadingPartitions &&
    !deviceOperationActive;

  return (
    <div className="space-y-6">
      {currentDeviceObj?.is_live_audit_running && (
        <p
          role="status"
          className="border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          Auditoría en vivo en curso para este dispositivo. Las acciones de auditoría y modificación están temporalmente deshabilitadas.
        </p>
      )}
      <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm flex flex-col lg:flex-row gap-4 items-end justify-between">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full lg:w-4/5">
          {/* Selector de Dispositivo */}
          <div>
            <label className="block text-xs font-semibold text-foreground uppercase mb-1">
              Dispositivo Firewall
            </label>
            <select
              value={selectedDevice}
              onChange={(event) => {
                const nextDeviceId = event.target.value;
                const nextDevice = devices.find((device) => device.id === nextDeviceId);
                setSelectedDevice(nextDeviceId);
                setSelectedPartition(
                  nextDevice?.has_vdom_enabled ? FULL_SCOPE_VALUE : GLOBAL_SCOPE_VALUE
                );
                setDevicePartitions([]);
                setReport(null);
                setLocalError(null);
                setAuditLockConflict(false);
                setLoadingPartitions(Boolean(nextDevice?.has_vdom_enabled));
              }}
              className="w-full p-2.5 bg-muted border border-ui rounded-lg text-sm text-foreground focus:ring-2 focus:ring-brand focus:outline-none"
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

            {currentDeviceObj?.has_vdom_enabled ? (
              <select
                value={selectedPartition}
                disabled={loadingPartitions}
                onChange={(e) => setSelectedPartition(e.target.value)}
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
              <div className="w-full p-2.5 bg-muted border border-ui rounded-lg text-xs text-secondary flex items-center gap-1.5 font-medium">
                <Globe className="w-3.5 h-3.5 text-brand" />
                <span>Monolítico (Auditoría Global de Chasis)</span>
              </div>
            )}
          </div>

          {/* Selector de Perfil */}
          <div>
            <label className="block text-xs font-semibold text-foreground uppercase mb-1">
              Perfil de Hardening
            </label>
            <select
              value={selectedProfile}
              onChange={(e) => setSelectedProfile(e.target.value)}
              className="w-full p-2.5 bg-muted border border-ui rounded-lg text-sm text-foreground focus:ring-2 focus:ring-brand focus:outline-none"
            >
              <option value="">-- Seleccionar Perfil --</option>
              {profiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name} ({prof.standard})
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={handleRunProfileAudit}
          disabled={!canRunAudit}
          className="w-full lg:w-auto px-6 py-2.5 bg-brand hover:bg-brand-hover text-white font-medium text-sm rounded-lg transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
        >
          {loading ? <span>Evaluando...</span> : <span>Ejecutar Evaluación</span>}
        </button>
      </div>

      {activeError && (
        <div
          role="alert"
          className={`border p-4 text-sm ${
            auditLockConflict
              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          <p className="font-semibold">
            {auditLockConflict ? 'Auditoría en curso para este firewall' : 'No se pudo ejecutar la auditoría'}
          </p>
          <p className="mt-1">{activeError}</p>
          {auditLockConflict && (
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
              El bloqueo distribuido protege al equipo de ejecuciones simultáneas. Vuelve a intentarlo cuando termine la evaluación actual.
            </p>
          )}
        </div>
      )}

      {/* Resultados de la Auditoría */}
      {displayedReport && (
        <div className="bg-surface p-4 sm:p-6 border border-ui shadow-sm space-y-6 font-sans">
          {/* Barra de pestañas para auditorías Full */}
          {deviceFullReport && selectedPartition === FULL_SCOPE_VALUE && deviceFullReport.partition_reports.length > 0 && (
            <div className="border-b border-ui pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-bold text-secondary tracking-wider">
                    Score Consolidado del Hardware:
                  </span>
                  <span className="text-xs font-bold text-brand dark:text-accent">
                    {deviceFullReport.overall_score}%
                  </span>
                </div>
                <span className="text-xs text-secondary">
                  {deviceFullReport.partition_reports.length} particiones evaluadas + Chasis Maestro
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveReportTab('CONSOLIDATED')}
                  aria-pressed={activeReportTab === 'CONSOLIDATED'}
                  className={resultScopeButtonClass(activeReportTab === 'CONSOLIDATED')}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Visión General Consolidada <span className="dark:text-accent">({deviceFullReport.overall_score}%)</span>
                </button>

                <button
                  onClick={() => setActiveReportTab('GLOBAL')}
                  aria-pressed={activeReportTab === 'GLOBAL'}
                  className={resultScopeButtonClass(activeReportTab === 'GLOBAL')}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Chasis Maestro ({deviceFullReport.global_chassis_report.score}%)
                </button>

                {deviceFullReport.partition_reports.map((partition) => (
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
              catalogRules={catalogRules}
              partitionName={currentPartitionName}
            />
          </AuditResultsFilterProvider>
        </div>
      )}
    </div>
  );
};