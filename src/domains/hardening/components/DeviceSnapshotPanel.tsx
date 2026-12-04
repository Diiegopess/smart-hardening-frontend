// src/domains/hardening/components/DeviceSnapshotPanel.tsx

import React, { useMemo, useState } from 'react';
import { Cpu, Globe, Inbox, Layers, RefreshCw } from 'lucide-react';
import type { AuditReport, ExportFormat } from '../hardening.types';
import { useAuditReportExport, useLatestSnapshot, useRulesCatalog } from '../useHardening';
import {
  buildFullDeviceExportPayload,
  buildFullDeviceReportFromSnapshot,
  buildFullDeviceScopeExportPayload,
} from '../auditExport';
import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';
import { resultScopeButtonClass } from '../utils/hardeningUI';

interface DeviceSnapshotPanelProps {
  deviceId: string;
  embedded?: boolean;
  snapshot?: AuditReport | null;
  emptyTitle?: string;
  /** Texto de ayuda del estado vacío (p. ej. dispositivos offline que se auditan por backup). */
  emptyHint?: string;
}

const CONSOLIDATED_TAB = 'CONSOLIDATED';
const GLOBAL_TAB = 'GLOBAL';

/** Muestra el último snapshot de hardening guardado del dispositivo; nunca ejecuta análisis. */
export const DeviceSnapshotPanel: React.FC<DeviceSnapshotPanelProps> = ({
  deviceId,
  embedded = false,
  snapshot,
  emptyTitle = 'Sin auditorías previas para este dispositivo',
  emptyHint = 'Ejecuta una evaluación desde el módulo Hardening › Auditoría en Vivo o por Archivo (.conf).',
}) => {
  const latest = useLatestSnapshot(snapshot === undefined ? deviceId : undefined);
  const selectedReport = snapshot === undefined ? latest.selectedReport : snapshot;
  const status = snapshot === undefined ? latest.status : snapshot ? 'found' : 'empty';
  const { error, refetch } = latest;
  const { exportAuditReport, exportAuditReportPayload, exporting, error: exportError } =
    useAuditReportExport();
  const catalogRules = useRulesCatalog();
  const [activeTab, setActiveTab] = useState<string>(CONSOLIDATED_TAB);

  // Vista por ámbitos del reporte maestro; null en equipos sin particiones.
  const scopedReport = useMemo(
    () => (selectedReport ? buildFullDeviceReportFromSnapshot(selectedReport) : null),
    [selectedReport]
  );

  const { displayedReport, partitionName, scopeMode } = useMemo((): {
    displayedReport: AuditReport | null;
    partitionName?: string;
    scopeMode?: 'CONSOLIDATED' | 'GLOBAL' | 'PARTITION';
  } => {
    if (!selectedReport || !scopedReport || activeTab === CONSOLIDATED_TAB) {
      return { displayedReport: selectedReport, scopeMode: scopedReport ? 'CONSOLIDATED' : undefined };
    }
    if (activeTab === GLOBAL_TAB) {
      return { displayedReport: scopedReport.global_chassis_report, scopeMode: 'GLOBAL' };
    }
    const partition = scopedReport.partition_reports.find((item) => item.partition_id === activeTab);
    if (!partition) {
      return { displayedReport: selectedReport, scopeMode: 'CONSOLIDATED' };
    }
    return {
      displayedReport: {
        ...selectedReport,
        partition_id: partition.partition_id,
        partition_name: partition.partition_name,
        score: partition.score,
        total_passed: partition.total_passed,
        total_partial: partition.total_partial,
        total_failed: partition.total_failed,
        total_not_applicable: partition.total_not_applicable,
        findings: partition.findings,
      },
      partitionName: partition.partition_name,
      scopeMode: 'PARTITION',
    };
  }, [selectedReport, scopedReport, activeTab]);

  const handleExport = (format: ExportFormat) => {
    if (!selectedReport) return;
    if (!scopedReport) {
      void exportAuditReport(selectedReport.id, format);
      return;
    }
    const payload =
      activeTab === CONSOLIDATED_TAB
        ? buildFullDeviceExportPayload(scopedReport)
        : buildFullDeviceScopeExportPayload(scopedReport, activeTab);
    void exportAuditReportPayload(payload, format);
  };

  if (status === 'loading') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 border border-ui bg-surface p-4 text-sm text-secondary"
      >
        <RefreshCw className="w-4 h-4 animate-spin text-brand" />
        Cargando el último snapshot guardado del dispositivo...
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div role="alert" className="border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
        <p className="font-semibold">No se pudo cargar el último snapshot guardado</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={refetch}
          className="mt-3 px-3 py-1.5 text-xs font-medium border border-amber-300 bg-surface hover:bg-amber-100 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (status === 'empty' || !selectedReport || !displayedReport) {
    return (
      <div
        data-testid="no-snapshot-state"
        className="flex flex-col items-center gap-3 border border-dashed border-ui bg-surface p-8 text-center"
      >
        <Inbox className="w-8 h-8 text-secondary" />
        <p className="text-sm font-semibold text-foreground">
          {emptyTitle}
        </p>
        <p className="text-xs text-secondary">{emptyHint}</p>
      </div>
    );
  }

  return (
    <div className={embedded ? 'space-y-6 font-sans' : 'bg-surface p-4 sm:p-6 border border-ui shadow-sm space-y-6 font-sans'}>
      {scopedReport && (
        <div className="border-b border-ui pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <span className="text-xs uppercase font-bold text-secondary tracking-wider">
              Ámbitos evaluados
            </span>
            <span className="text-xs text-secondary">
              {scopedReport.partition_reports.length} particiones + Chasis Global
            </span>
          </div>
          <div role="tablist" aria-label="Ámbitos del snapshot" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === CONSOLIDATED_TAB}
              onClick={() => setActiveTab(CONSOLIDATED_TAB)}
              className={resultScopeButtonClass(activeTab === CONSOLIDATED_TAB)}
            >
              <Cpu className="w-3.5 h-3.5" />
              Consolidado <span className="dark:text-accent">({scopedReport.overall_score}%)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === GLOBAL_TAB}
              onClick={() => setActiveTab(GLOBAL_TAB)}
              className={resultScopeButtonClass(activeTab === GLOBAL_TAB)}
            >
              <Globe className="w-3.5 h-3.5" />
              Chasis Global ({scopedReport.global_chassis_report.score}%)
            </button>
            {scopedReport.partition_reports.map((partition) => (
              <button
                key={partition.partition_id}
                type="button"
                role="tab"
                aria-selected={activeTab === partition.partition_id}
                onClick={() => setActiveTab(partition.partition_id)}
                className={resultScopeButtonClass(activeTab === partition.partition_id, true)}
              >
                <Layers className="w-3.5 h-3.5" />
                {partition.partition_name} ({partition.score}%)
              </button>
            ))}
          </div>
        </div>
      )}

      {exportError && (
        <div role="alert" className="border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {exportError}
        </div>
      )}

      <AuditResultsFilterProvider key={displayedReport.id}>
        <AuditSummaryMetrics
          report={displayedReport}
          exporting={exporting}
          onExport={handleExport}
          partitionName={partitionName}
          scopeMode={scopeMode}
        />
        <AuditFindingsTable
          findings={displayedReport.findings}
          catalogRules={catalogRules}
          partitionName={partitionName}
        />
      </AuditResultsFilterProvider>
    </div>
  );
};

export default DeviceSnapshotPanel;
