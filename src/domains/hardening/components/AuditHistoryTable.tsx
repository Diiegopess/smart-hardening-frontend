// src/domains/hardening/components/AuditHistoryTable.tsx

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import type {
  AuditReportListItem,
  AuditReport,
  ExportFormat,
  RuleCatalogItem,
} from '../hardening.types';
import { hardeningService } from '../hardeningService';
import { useHardening } from '../useHardening';
import { parseApiError } from '../../../shared/utils/errorHandler';
import { Globe, Layers } from 'lucide-react';

import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';

interface AuditHistoryTableProps {
  onSelectReport?: (report: AuditReport) => void;
  catalogRules?: RuleCatalogItem[];
}

type MainSortField = 'executed_at' | 'device_name' | 'total_passed' | 'total_failed' | 'score';
type SortDirection = 'asc' | 'desc';

const EMPTY_CATALOG_RULES: RuleCatalogItem[] = [];

export const AuditHistoryTable: React.FC<AuditHistoryTableProps> = ({
  onSelectReport,
  catalogRules = EMPTY_CATALOG_RULES,
}) => {
  const [reports, setReports] = useState<AuditReportListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const { exportAuditReport: exportReport, exporting } = useHardening(undefined, {
    loadInitialData: false,
    catalogRules,
  });

  const [selectedReport, setSelectedReport] = useState<AuditReport | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);

  const [mainSortField, setMainSortField] = useState<MainSortField>('executed_at');
  const [mainSortDir, setMainSortDir] = useState<SortDirection>('desc');

  const fetchHistory = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true);
        setError(null);
      }
      const data = await hardeningService.getAuditReports({ limit: 50 });
      setReports(data || []);
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message || 'Error al cargar el historial de auditorías');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The fetch updates state only after its network request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchHistory(false);
  }, [fetchHistory]);

  // Cierre del modal con tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedReport) {
        setSelectedReport(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReport]);

  const handleViewDetails = useCallback(
    async (reportId: string) => {
      try {
        setLoadingDetailId(reportId);
        const detail = await hardeningService.getAuditReportById(reportId);
        if (onSelectReport) {
          onSelectReport(detail);
        } else {
          setSelectedReport(detail);
        }
      } catch (err: unknown) {
        const parsed = parseApiError(err);
        alert(`No se pudo cargar el detalle: ${parsed.message}`);
      } finally {
        setLoadingDetailId(null);
      }
    },
    [onSelectReport]
  );

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      if (!selectedReport?.id) return;
      await exportReport(selectedReport.id, format);
    },
    [exportReport, selectedReport]
  );

  const handleMainSort = useCallback((field: MainSortField) => {
    setMainSortField((prevField) => {
      if (prevField === field) {
        setMainSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }
      setMainSortDir('asc');
      return field;
    });
  }, []);

  const sortedReports = useMemo(() => {
    return [...reports].sort((a, b) => {
      let comparison = 0;
      if (mainSortField === 'executed_at') {
        comparison =
          new Date(a.executed_at || 0).getTime() -
          new Date(b.executed_at || 0).getTime();
      } else if (mainSortField === 'device_name') {
        const nameA = a.device_id || '';
        const nameB = b.device_id || '';
        comparison = nameA.localeCompare(nameB);
      } else if (mainSortField === 'total_passed') {
        comparison = (a.total_passed || 0) - (b.total_passed || 0);
      } else if (mainSortField === 'total_failed') {
        comparison = (a.total_failed || 0) - (b.total_failed || 0);
      } else if (mainSortField === 'score') {
        comparison = (a.score || 0) - (b.score || 0);
      }
      return mainSortDir === 'asc' ? comparison : -comparison;
    });
  }, [reports, mainSortField, mainSortDir]);

  if (loading) {
    return (
      <div className="p-8 text-center text-secondary bg-surface border border-ui">
        <p className="text-sm animate-pulse">Cargando historial de evaluaciones...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 text-red-700 border border-red-200 flex justify-between items-center text-sm">
        <span>{error}</span>
        <button
          onClick={() => void fetchHistory()}
          className="px-3 py-1 border border-red-200 bg-surface hover:bg-red-100 text-red-700 font-medium transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-ui shadow-sm space-y-4 p-4 sm:p-6 font-sans">
      <div className="flex flex-wrap gap-4 justify-between items-center border-b border-ui pb-4">
        <div>
          <h3 className="text-lg font-bold text-brand">Historial de Evaluaciones</h3>
          <p className="mt-1 text-sm text-secondary">
            Snapshots guardados al registrar o actualizar un dispositivo
          </p>
        </div>
        <button
          onClick={() => void fetchHistory()}
          className="px-3 py-1.5 text-xs bg-transparent hover:underline text-brand font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
        >
          🔄 Actualizar
        </button>
      </div>

      <div role="region" aria-label="Historial de evaluaciones" tabIndex={0} className="max-w-full overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <table className="w-full min-w-[1100px] table-fixed text-left text-sm text-secondary [&_td]:[overflow-wrap:anywhere]">
          <caption className="sr-only">Evaluaciones de hardening guardadas</caption>
          <colgroup>
            <col style={{ width: '16%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <thead className="bg-muted text-xs text-brand uppercase border-b border-ui select-none">
            <tr>
              <th
                scope="col"
                onClick={() => handleMainSort('executed_at')}
                className="px-4 py-3 cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>ID / Fecha</span>
                  {mainSortField === 'executed_at' && (
                    <span className="text-brand font-bold">{mainSortDir === 'asc' ? '▲' : '▼'}</span>
                  )}
                </div>
              </th>
              <th
                scope="col"
                onClick={() => handleMainSort('device_name')}
                className="px-4 py-3 cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Dispositivo</span>
                  {mainSortField === 'device_name' && (
                    <span className="text-brand font-bold">{mainSortDir === 'asc' ? '▲' : '▼'}</span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-4 py-3">Alcance / Ámbito</th>
              <th scope="col" className="px-4 py-3">Tipo Ejecución</th>
              <th
                scope="col"
                onClick={() => handleMainSort('total_passed')}
                className="px-4 py-3 text-center cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Aprobadas</span>
                  {mainSortField === 'total_passed' && (
                    <span className="text-brand font-bold">{mainSortDir === 'asc' ? '▲' : '▼'}</span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-4 py-3 text-center">Parciales</th>
              <th
                scope="col"
                onClick={() => handleMainSort('total_failed')}
                className="px-4 py-3 text-center cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Fallidas</span>
                  {mainSortField === 'total_failed' && (
                    <span className="text-brand font-bold">{mainSortDir === 'asc' ? '▲' : '▼'}</span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-4 py-3 text-center">No Aplica</th>
              <th
                scope="col"
                onClick={() => handleMainSort('score')}
                className="px-4 py-3 text-center cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Cumplimiento</span>
                  {mainSortField === 'score' && (
                    <span className="text-brand font-bold">{mainSortDir === 'asc' ? '▲' : '▼'}</span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-4 py-3 text-right">Opciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ui">
            {sortedReports.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-secondary italic">
                  No se registran auditorías guardadas aún.
                </td>
              </tr>
            ) : (
              sortedReports.map((item) => {
                const isPartition = !!item.partition_id;

                return (
                  <tr key={item.id} className="hover:bg-canvas transition-colors">
                    <td className="px-4 py-3 align-middle">
                      <span className="font-mono text-xs font-bold text-foreground block">
                        {item.id ? `${item.id.substring(0, 8)}...` : 'N/A'}
                      </span>
                      <span className="text-[11px] text-secondary">
                        {item.executed_at
                          ? new Date(item.executed_at).toLocaleString()
                          : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle font-medium text-foreground">
                      <div>
                        <p>{item.device_id ? `${item.device_id.substring(0, 8)}...` : 'Desconocido'}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      {isPartition ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-800 dark:text-accent">
                          <Layers className="w-3 h-3 text-purple-600 dark:text-accent" />
                          PARTITION
                          {` · ${item.partition_name || 'Nombre no disponible'}`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-brand">
                          <Globe className="w-3 h-3 text-brand" />
                          GLOBAL
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-middle text-xs">
                      <span className="text-foreground font-mono text-[11px]">
                        {item.execution_type || 'Manual'}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle text-center font-bold text-green-600">
                      {item.total_passed ?? 0}
                    </td>
                    <td className="px-4 py-3 align-middle text-center font-bold text-amber-600">
                      {item.total_partial ?? 0}
                    </td>
                    <td className="px-4 py-3 align-middle text-center font-bold text-red-600">
                      {item.total_failed ?? 0}
                    </td>
                    <td className="px-4 py-3 align-middle text-center font-bold text-secondary">
                      {item.total_not_applicable ?? 0}
                    </td>
                    <td className="px-4 py-3 align-middle text-center">
                      <span className="text-xs font-bold text-brand">
                        {item.score !== undefined && item.score !== null ? `${Math.round(item.score)}%` : '0%'}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle text-right">
                      <button
                        onClick={() => handleViewDetails(item.id)}
                        disabled={loadingDetailId === item.id}
                        className="bg-transparent hover:underline text-brand text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer disabled:opacity-50"
                      >
                        {loadingDetailId === item.id ? 'Cargando...' : 'Ver Detalle'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Reutilizado con Componentes Shared */}
      {selectedReport && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="bg-surface shadow-lg w-full max-w-5xl max-h-[90vh] overflow-hidden border border-ui flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b bg-canvas">
              <div>
                <h3 className="text-base font-bold text-brand">Detalle de Auditoría Guardada</h3>
                <p className="text-xs text-secondary font-mono">ID: {selectedReport.id}</p>
              </div>
              <button
                onClick={() => setSelectedReport(null)}
                className="text-secondary hover:text-brand p-1 hover:bg-muted transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                aria-label="Cerrar modal"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <AuditResultsFilterProvider key={selectedReport.id}>
                <AuditSummaryMetrics
                  report={selectedReport}
                  exporting={exporting}
                  onExport={handleExport}
                  showExportButtons={true}
                />

                <AuditFindingsTable
                  findings={selectedReport.findings}
                  catalogRules={catalogRules}
                  partitionName={selectedReport.partition_name}
                />
              </AuditResultsFilterProvider>
            </div>

            <div className="flex justify-end px-6 py-3 bg-canvas border-t border-ui">
              <button
                onClick={() => setSelectedReport(null)}
                className="px-4 py-1.5 bg-surface hover:bg-muted text-brand font-medium text-xs border border-ui transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};