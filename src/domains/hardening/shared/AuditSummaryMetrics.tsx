// src/domains/hardening/shared/AuditSummaryMetrics.tsx

import React from 'react';
import type { ReactNode } from 'react';
import type { AuditReport, ExportFormat } from '../hardening.types';
import { Cpu, Globe, Layers } from 'lucide-react';
import ActionsMenu from '../../../shared/components/ActionsMenu';
import { useAuditResultsFilter } from './AuditResultsFilterContext';

interface AuditSummaryMetricsProps {
  report: AuditReport;
  exporting?: boolean;
  onExport?: (format: ExportFormat) => void;
  showExportButtons?: boolean;
  allowLocalExport?: boolean;
  partitionName?: string;
  scopeMode?: 'CONSOLIDATED' | 'GLOBAL' | 'PARTITION';
  children?: ReactNode;
}

export const AuditSummaryMetrics: React.FC<AuditSummaryMetricsProps> = ({
  report,
  exporting = false,
  onExport,
  showExportButtons = true,
  allowLocalExport = false,
  partitionName,
  scopeMode,
  children,
}) => {
  const totalScore = Math.round(report.score || 0);

  // Deducir el alcance efectivo si no se pasa explícito
  const isConsolidated =
    scopeMode === 'CONSOLIDATED' ||
    (!report.partition_id && !partitionName && !report.partition_name &&
      report.findings.some((finding) => !!finding.partition_name));
  const isPartition = scopeMode === 'PARTITION' || (!!report.partition_id && !isConsolidated);

  const evaluatedCount =
    report.total_passed +
    (report.total_partial ?? 0) +
    report.total_failed +
    report.total_not_applicable;
  const effectiveCount = evaluatedCount - report.total_not_applicable;
  const resultsFilter = useAuditResultsFilter();
  const filterStatus = resultsFilter?.filterStatus ?? 'ALL';

  const metrics = [
    { status: 'ALL' as const, label: 'Evaluadas', count: evaluatedCount, hoverStyles: 'hover:bg-muted dark:hover:bg-muted' },
    { status: 'PASSED' as const, label: 'Aprobadas', count: report.total_passed, hoverStyles: 'hover:bg-emerald-50 dark:hover:bg-muted' },
    { status: 'PARTIAL' as const, label: 'Parciales', count: report.total_partial ?? 0, hoverStyles: 'hover:bg-amber-50 dark:hover:bg-muted' },
    { status: 'FAILED' as const, label: 'Fallidas', count: report.total_failed, hoverStyles: 'hover:bg-rose-50 dark:hover:bg-muted' },
    { status: 'NOT_APPLICABLE' as const, label: 'No Aplican', count: report.total_not_applicable ?? 0, hoverStyles: 'hover:bg-slate-50 dark:hover:bg-muted' },
  ];

  return (
    <div className={`${children ? 'space-y-3' : 'space-y-6'} font-sans`}>
      {/* Cabecera, Botones de Exportación y Puntuación General */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${children ? '' : 'pb-4'}`}>
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="text-lg font-bold text-brand">
              Resumen de Cumplimiento
            </h3>

            {isConsolidated ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-brand">
                <Cpu className="w-3.5 h-3.5" />
                Dispositivo Completo (Integral)
              </span>
            ) : isPartition ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-800 dark:text-accent">
                <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-accent" />
                Partición: {partitionName || report.partition_name || 'Nombre no disponible'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-brand">
                <Globe className="w-3.5 h-3.5 text-brand" />
                Chasis Maestro (Scope GLOBAL)
              </span>
            )}
          </div>
          <p className="text-xs text-secondary font-mono break-all">ID Reporte: {report.id}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showExportButtons &&
            onExport &&
            (allowLocalExport ||
              (!report.id.startsWith('offline-') && !report.id.startsWith('backup-'))) && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-secondary">Exportar</span>
                <ActionsMenu label="Opciones de exportación">
                <button
                  role="menuitem"
                  onClick={() => onExport('docx')}
                  disabled={exporting}
                  className="text-brand"
                >
                  DOCX
                </button>
                <button
                  role="menuitem"
                  onClick={() => onExport('pdf')}
                  disabled={exporting}
                  className="text-brand"
                >
                  PDF
                </button>
                </ActionsMenu>
              </div>
            )}

          <div className="flex items-center gap-3 px-4 py-2">
            <div>
              <p className="text-xs font-bold text-secondary uppercase">
                {isConsolidated ? 'Puntaje Consolidado' : 'Puntaje Obtenido'}
              </p>
              <p className={`text-2xl font-bold text-brand ${isConsolidated ? 'dark:text-accent' : ''}`}>
                {totalScore}%
              </p>
            </div>
            {effectiveCount === 0 && (
              <p className="text-xs text-secondary">
                Sin reglas efectivamente evaluadas. Este ámbito no aporta al promedio consolidado;
                su 0% no representa un incumplimiento.
              </p>
            )}
          </div>
        </div>
      </div>

      {children}

      <ul
        aria-label="Resumen de controles"
        className="flex items-stretch divide-x divide-ui overflow-x-auto border-y border-ui text-center"
      >
        {metrics.map((metric) => (
          <li key={metric.status} className="min-w-max flex-1">
            <button
              type="button"
              onClick={() => resultsFilter?.setFilterStatus(metric.status)}
              disabled={!resultsFilter}
              aria-pressed={filterStatus === metric.status}
              className={`h-full w-full whitespace-nowrap px-4 py-3 font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-brand disabled:cursor-default ${metric.hoverStyles} ${
                filterStatus === metric.status
                  ? 'text-brand'
                  : 'text-foreground hover:text-brand'
              }`}
            >
              {metric.label}: {metric.count}
              {metric.status === 'ALL' || metric.status === 'NOT_APPLICABLE'
                ? ''
                : `/${effectiveCount}`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};