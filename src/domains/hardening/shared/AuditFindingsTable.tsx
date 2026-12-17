// src/domains/hardening/shared/AuditFindingsTable.tsx

import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { Finding, RuleCatalogItem } from '../hardening.types';
import {
  buildRuleLookup,
  compareRuleIds,
  findRuleInLookup,
  getFindingRuleCode,
} from '../utils/ruleOrdering';
import { SEVERITY_LABELS, SEVERITY_TEXT_CLASSES, STATUS_LABELS, STATUS_TEXT_CLASSES } from '../utils/hardeningUI';
import { Search } from 'lucide-react';
import { useAuditResultsFilter } from './AuditResultsFilterContext';
import { prepareFindingPresentation } from '../utils/findingPresentation';
import { RemediationDialog, type RemediationContent } from './RemediationDialog';

interface AuditFindingsTableProps {
  findings: Finding[];
  catalogRules?: RuleCatalogItem[];
  partitionName?: string | null;
}

type SortField = 'rule_id' | 'status';
type SortDirection = 'asc' | 'desc';

const EMPTY_FINDINGS: Finding[] = [];
const EMPTY_CATALOG_RULES: RuleCatalogItem[] = [];

const FINDING_ROW_CLASSES: Record<Finding['status'], string> = {
  PASSED: 'bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-surface dark:hover:bg-muted',
  PARTIAL: 'bg-amber-50/70 hover:bg-amber-100/70 dark:bg-surface dark:hover:bg-muted',
  FAILED: 'bg-rose-50/70 hover:bg-rose-100/70 dark:bg-surface dark:hover:bg-muted',
  NOT_APPLICABLE: 'bg-slate-50/70 hover:bg-slate-100/70 dark:bg-surface dark:hover:bg-muted',
};

export const AuditFindingsTable: React.FC<AuditFindingsTableProps> = ({
  findings = EMPTY_FINDINGS,
  catalogRules = EMPTY_CATALOG_RULES,
  partitionName,
}) => {
  const filterStatus = useAuditResultsFilter()?.filterStatus ?? 'ALL';
  const [searchTerm, setSearchTerm] = useState<string>('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [sortField, setSortField] = useState<SortField>('rule_id');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [expandedResults, setExpandedResults] = useState<Record<string, boolean>>({});
  const ruleLookup = useMemo(() => buildRuleLookup(catalogRules), [catalogRules]);
  const [remediationView, setRemediationView] = useState<RemediationContent | null>(null);

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }, [sortField]);

  const toggleRowAccordion = useCallback((rowKey: string) => {
    setExpandedRows((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  }, []);

  const toggleResult = useCallback((rowKey: string) => {
    setExpandedResults((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  }, []);

  const handleDetailsKeyDown = useCallback((event: React.KeyboardEvent, rowKey: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      toggleResult(rowKey);
    }
  }, [toggleResult]);

  const processedFindings = useMemo(() => {
    const query = deferredSearchTerm.trim().toLowerCase();
    const filtered = findings.filter((f) => {
      if (filterStatus !== 'ALL' && f.status !== filterStatus) return false;
      if (query) {
        const matchedRule = findRuleInLookup(ruleLookup, f);
        const name = (f.rule_name || matchedRule?.name || '').toLowerCase();
        const id = getFindingRuleCode(f).toLowerCase();
        return id.includes(query) || name.includes(query);
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aNotApplicable = a.status === 'NOT_APPLICABLE';
      const bNotApplicable = b.status === 'NOT_APPLICABLE';
      if (aNotApplicable !== bNotApplicable) {
        return aNotApplicable ? 1 : -1;
      }

      const comp =
        sortField === 'rule_id'
          ? compareRuleIds(getFindingRuleCode(a), getFindingRuleCode(b))
          : a.status.localeCompare(b.status);
      return sortDirection === 'asc' ? comp : -comp;
    });
  }, [findings, filterStatus, deferredSearchTerm, ruleLookup, sortField, sortDirection]);

  const displayFindings = useMemo(
    () =>
      processedFindings.map((finding) =>
        prepareFindingPresentation(finding, ruleLookup, partitionName),
      ),
    [processedFindings, ruleLookup, partitionName],
  );

  return (
    <div className="space-y-4">
      {/* Barra de Filtros y Búsqueda */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pt-2">
        <h4 className="text-sm font-bold text-brand">
          Detalle por Regla ({processedFindings.length})
        </h4>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Input de Búsqueda Rápida */}
          <div className="relative flex-1 md:w-56">
            <Search className="w-3.5 h-3.5 text-secondary absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Buscar regla o ID"
              placeholder="Buscar regla o ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1 bg-muted border border-ui rounded-md text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-brand"
            />
          </div>

        </div>
      </div>

      {/* Tabla de Resultados */}
      <div
        role="region"
        aria-label="Resultados por regla"
        tabIndex={0}
        className="max-w-full overflow-x-auto border border-ui/60 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
      >
        <table className="w-full min-w-[1000px] table-fixed text-left text-xs text-secondary border-collapse [&_td]:[overflow-wrap:anywhere]">
          <caption className="sr-only">Hallazgos de hardening por regla y ámbito</caption>
          <colgroup>
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '10%' }} />
          </colgroup>
          <thead className="bg-muted text-[11px] text-brand uppercase border-b border-ui select-none">
            <tr>
              <th
                scope="col"
                aria-sort={sortField === 'rule_id' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                className="px-3 py-2"
              >
                <button type="button" onClick={() => handleSort('rule_id')} className="flex items-center gap-1 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                  <span>Regla / ID</span>
                  {sortField === 'rule_id' && (
                    <span aria-hidden="true" className="text-brand font-bold">
                      {sortDirection === 'asc' ? '▲' : '▼'}
                    </span>
                  )}
                </button>
              </th>
              <th scope="col" className="px-3 py-2">Ámbito / Partición</th>
              <th
                scope="col"
                aria-sort={sortField === 'status' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                className="px-3 py-2"
              >
                <button type="button" onClick={() => handleSort('status')} className="flex items-center gap-1 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                  <span>Estado</span>
                  {sortField === 'status' && (
                    <span aria-hidden="true" className="text-brand font-bold">
                      {sortDirection === 'asc' ? '▲' : '▼'}
                    </span>
                  )}
                </button>
              </th>
              <th scope="col" className="px-3 py-2">Severidad</th>
              <th scope="col" className="px-3 py-2">Cumplimiento</th>
              <th scope="col" className="px-3 py-2">Resumen / resultado</th>
              <th scope="col" className="px-3 py-2">Criterio de cumplimiento</th>
              <th scope="col" className="px-3 py-2 text-right">Opciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ui">
            {displayFindings.map((row) => {
              const {
                finding,
                ruleCode,
                ruleName,
                ruleDesc,
                result,
                evidence,
                evidenceGroups,
                hasDefaultedFields,
                criterion,
                rationale,
                remediationCommand,
                remediationDescription,
                findingPartitionName,
                ruleScope,
              } = row;
              const rowKey = `${row.finding.partition_id ?? row.finding.partition_name ?? 'global'}-${row.finding.rule_id ?? row.ruleCode}`;
              const isExpanded = expandedRows[rowKey] ?? false;
              const isResultExpanded = expandedResults[rowKey] ?? false;
              const hasDetails = Boolean(result || evidence || evidenceGroups.length > 0 || hasDefaultedFields || criterion);

              return (
                <React.Fragment key={rowKey}>
                  <tr
                    onClick={() => toggleRowAccordion(rowKey)}
                    className={`cursor-pointer transition-colors ${FINDING_ROW_CLASSES[finding.status]}`}
                  >
                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        className="font-mono font-medium text-brand hover:text-brand-hover text-xs flex items-center gap-1.5 cursor-pointer transition-colors group"
                        title="Haz clic para alternar detalle"
                      >
                        <span className="text-secondary group-hover:text-brand transition-transform">
                          {isExpanded ? '▼' : '▶'}
                        </span>
                        <span className="underline decoration-dotted underline-offset-2">
                          {ruleCode}
                        </span>
                      </button>
                    </td>

                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          ruleScope === 'VDOM' || ruleScope === 'PARTITION'
                            ? 'text-purple-700 dark:text-accent'
                            : 'text-brand'
                        }`}
                      >
                        {findingPartitionName || ruleScope}
                      </span>
                    </td>

                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <span
                        className={`text-xs font-bold uppercase ${
                          STATUS_TEXT_CLASSES[finding.status]
                        }`}
                      >
                        {STATUS_LABELS[finding.status] || finding.status}
                      </span>
                    </td>

                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <span className={`text-xs font-semibold ${
                        SEVERITY_TEXT_CLASSES[finding.severity] || 'text-secondary'
                      }`}>
                        {SEVERITY_LABELS[finding.severity] || 'No disponible'}
                      </span>
                    </td>

                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <span
                        className={`font-mono text-xs font-bold ${
                          finding.status === 'PASSED'
                            ? 'text-green-700 dark:text-green-300'
                            : finding.status === 'NOT_APPLICABLE'
                            ? 'text-secondary'
                            : 'text-red-600 dark:text-red-300'
                        }`}
                      >
                        {finding.status === 'NOT_APPLICABLE'
                          ? 'N/A'
                          : typeof finding.compliance_score === 'number' && Number.isFinite(finding.compliance_score)
                            ? `${finding.compliance_score}%`
                            : 'No disponible'}
                      </span>
                    </td>

                    <td
                      className="px-3 py-2 align-top text-[11px] text-foreground"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (hasDetails) toggleResult(rowKey);
                      }}
                    >
                      <div
                        role={hasDetails ? 'button' : undefined}
                        tabIndex={hasDetails ? 0 : undefined}
                        aria-expanded={hasDetails ? isResultExpanded : undefined}
                        onKeyDown={hasDetails ? (event) => handleDetailsKeyDown(event, rowKey) : undefined}
                        className={`leading-relaxed focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${isResultExpanded ? '' : 'line-clamp-3'}`}
                      >
                        {result && <div className="whitespace-pre-wrap">{result}</div>}
                        {(evidence || evidenceGroups.length > 0 || hasDefaultedFields) && (
                          <div className="mt-2">
                            <span className="font-semibold">
                              Evidencia observada{hasDefaultedFields && ' (configuración predeterminada)'}:
                            </span>
                            {evidence && (
                              <div className="font-mono whitespace-pre-wrap">{evidence}</div>
                            )}
                            {!evidence && evidenceGroups.length === 0 && 'No disponible'}
                            {evidenceGroups.length > 0 && (
                              <ul className="mt-2 space-y-2">
                                {evidenceGroups.map((group, groupIndex) => (
                                  <li key={`${group.subject ?? 'item'}-${groupIndex}`}>
                                    {group.subject && (
                                      <div className="font-semibold">{group.subject}</div>
                                    )}
                                    <ul className="ml-3 list-disc space-y-1">
                                      {group.observations.map((observation, observationIndex) => (
                                        <li key={`${observation.field ?? 'field'}-${observationIndex}`}>
                                          <span className="font-semibold">
                                            {observation.field || 'Campo'}:
                                          </span>{' '}
                                          {observation.observed ?? 'No disponible'}
                                        </li>
                                      ))}
                                    </ul>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                        {!result && !evidence && evidenceGroups.length === 0 && !hasDefaultedFields && 'No disponible'}
                      </div>
                    </td>

                    <td
                      className="px-3 py-2 align-top text-[11px] text-secondary"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (hasDetails) toggleResult(rowKey);
                      }}
                    >
                      <div
                        role={hasDetails ? 'button' : undefined}
                        tabIndex={hasDetails ? 0 : undefined}
                        aria-expanded={hasDetails ? isResultExpanded : undefined}
                        onKeyDown={hasDetails ? (event) => handleDetailsKeyDown(event, rowKey) : undefined}
                        className={`leading-relaxed whitespace-pre-wrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${isResultExpanded ? '' : 'line-clamp-3'}`}
                      >
                        {criterion || 'No disponible'}
                      </div>
                    </td>

                    <td className="px-3 py-2 align-top text-right whitespace-nowrap">
                      {finding.status !== 'PASSED' &&
                        finding.status !== 'NOT_APPLICABLE' &&
                        remediationCommand && (
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setRemediationView({
                                code: ruleCode,
                                name: ruleName,
                                description: remediationDescription,
                                cmd: remediationCommand,
                                criterion,
                                rationale,
                              });
                            }}
                            className="ml-auto cursor-pointer text-xs font-medium text-secondary transition-colors hover:text-foreground hover:font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            Remediación
                          </button>
                        )}
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr onClick={() => toggleRowAccordion(rowKey)} className="cursor-pointer bg-canvas">
                      <td colSpan={5} className="px-5 py-4">
                        <p className="text-secondary leading-relaxed text-xs">
                          {ruleDesc}
                        </p>
                      </td>
                      <td colSpan={3} />
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {remediationView && <RemediationDialog content={remediationView} onClose={() => setRemediationView(null)} />}
    </div>
  );
};