// src/domains/hardening/shared/AuditFindingsTable.tsx

import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { Finding, FindingEvidenceGroup, RuleCatalogItem } from '../hardening.types';
import {
  buildRuleLookup,
  compareRuleIds,
  findRuleInLookup,
  getFindingRuleCode,
} from '../utils/ruleOrdering';
import { SEVERITY_LABELS, SEVERITY_TEXT_CLASSES, STATUS_LABELS, STATUS_TEXT_CLASSES } from '../utils/hardeningUI';
import { Search } from 'lucide-react';
import { useAuditResultsFilter } from './AuditResultsFilterContext';

interface AuditFindingsTableProps {
  findings: Finding[];
  catalogRules?: RuleCatalogItem[];
  partitionName?: string | null;
}

type SortField = 'rule_id' | 'status';
type SortDirection = 'asc' | 'desc';

interface ExpandedRowState {
  description: boolean;
  values: boolean;
}

const EMPTY_FINDINGS: Finding[] = [];
const EMPTY_CATALOG_RULES: RuleCatalogItem[] = [];

const FINDING_ROW_CLASSES: Record<Finding['status'], string> = {
  PASSED: 'bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-surface dark:hover:bg-muted',
  PARTIAL: 'bg-amber-50/70 hover:bg-amber-100/70 dark:bg-surface dark:hover:bg-muted',
  FAILED: 'bg-rose-50/70 hover:bg-rose-100/70 dark:bg-surface dark:hover:bg-muted',
  NOT_APPLICABLE: 'bg-slate-50/70 hover:bg-slate-100/70 dark:bg-surface dark:hover:bg-muted',
};

const addObservedValueSpacing = (value: string): string =>
  value.replace(/(\r?\n)(?=Valor actual\b)/g, '$1$1');

const EVIDENCE_FIELD_LABELS: Record<string, string> = {
  action: 'Acción',
  'admin-port': 'Puerto administrativo',
  'internet-service': 'Servicio ISDB de destino',
  'internet-service-name': 'Nombre ISDB de destino',
  'internet-service-src': 'Servicio ISDB de origen',
  'internet-service-src-name': 'Nombre ISDB de origen',
  policyid: 'Política',
  service: 'Servicio',
  status: 'Estado',
};

const evidenceFieldLabel = (field: string): string => {
  const normalized = field.replace(/\s*\(default\)$/i, '').trim();
  return (
    EVIDENCE_FIELD_LABELS[normalized.toLowerCase()] ||
    normalized.replace(/[-_]/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
  );
};

const mergeEvidenceGroups = (groups: FindingEvidenceGroup[]): FindingEvidenceGroup[] => {
  const mergedGroups = new Map<string, FindingEvidenceGroup>();
  const observationIndexes = new Map<string, Map<string, number>>();

  groups.forEach((group) => {
    const groupKey = group.subject
      ? JSON.stringify([group.subject_label ?? null, group.subject])
      : 'finding';
    const mergedGroup = mergedGroups.get(groupKey) ?? {
      ...group,
      observations: [],
    };
    mergedGroups.set(groupKey, mergedGroup);
    const indexes = observationIndexes.get(groupKey) ?? new Map<string, number>();
    observationIndexes.set(groupKey, indexes);

    group.observations.forEach((observation) => {
      const observed = observation.observed_display || observation.observed;
      const observationKey = JSON.stringify([observation.field, observed]);
      const existingIndex = indexes.get(observationKey);
      if (existingIndex === undefined) {
        indexes.set(observationKey, mergedGroup.observations.length);
        mergedGroup.observations.push({ ...observation });
        return;
      }

      const existing = mergedGroup.observations[existingIndex];
      const expectedValues = [
        existing.expected_display || existing.expected,
        observation.expected_display || observation.expected,
      ].filter((value): value is string => !!value);
      const uniqueExpectedValues = [...new Set(expectedValues)];
      if (uniqueExpectedValues.length) {
        existing.expected_display = uniqueExpectedValues.join('; ');
      }
    });
  });

  return [...mergedGroups.values()];
};

const formatEvidenceGroups = (groups: FindingEvidenceGroup[]): string =>
  groups
    .map((group) => {
      const heading = group.subject
        ? `${evidenceFieldLabel(group.subject_label || 'Elemento')} ${group.subject}:\n`
        : '';
      const observations = group.observations
        .map((observation) => {
          const label = evidenceFieldLabel(observation.field_label || observation.field);
          const expected = observation.expected_display || observation.expected;
          const observed = observation.observed_display || observation.observed;
          return [
            `${label}:`,
            expected ? `Esperado: ${expected}` : null,
            observed,
          ].filter(Boolean).join('\n');
        })
        .join('\n');
      return `${heading}${observations}`;
    })
    .filter(Boolean)
    .join('\n\n');

const formatExpectedValues = (groups: FindingEvidenceGroup[]): string | null => {
  const expectedValues = new Set<string>();
  const lines: string[] = [];

  groups.forEach((group) => {
    group.observations.forEach((observation) => {
      const expected = observation.expected_display || observation.expected;
      if (!expected) return;

      const field = evidenceFieldLabel(observation.field_label || observation.field);
      const key = `${field}\u0000${expected}`;
      if (expectedValues.has(key)) return;

      expectedValues.add(key);
      lines.push(`${field}: ${expected}`);
    });
  });

  return lines.length ? lines.join('\n') : null;
};

const isEvidenceGroup = (value: unknown): value is FindingEvidenceGroup =>
  !!value &&
  typeof value === 'object' &&
  'observations' in value &&
  Array.isArray(value.observations);

const ObservedEvidenceCell = React.memo(({
  evidenceGroups,
  legacyEvidence,
  isExpanded,
}: {
  evidenceGroups: FindingEvidenceGroup[];
  legacyEvidence: string;
  isExpanded: boolean;
}) => (
  <div className={`leading-relaxed ${isExpanded ? '' : 'line-clamp-3'} space-y-1`}>
    {evidenceGroups.length > 0 ? (
      evidenceGroups.map((group, groupIndex) => (
        <div key={`${group.subject ?? 'finding'}-${groupIndex}`}>
          {group.subject && (
            <p className="font-semibold">
              {evidenceFieldLabel(group.subject_label || 'Elemento')} {group.subject}
            </p>
          )}
          <ul className={group.subject ? 'pl-2' : ''}>
            {group.observations.map((observation, observationIndex) => (
              <li key={`${observation.field}-${observationIndex}`}>
                <p>
                  <span className="font-semibold">
                    {evidenceFieldLabel(observation.field_label || observation.field)}:{' '}
                  </span>
                  {observation.observed_display || observation.observed}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ))
    ) : (
      legacyEvidence
    )}
  </div>
));

const ComplianceCriterionCell = React.memo(({
  complianceCriterion,
  isExpanded,
}: {
  complianceCriterion: string;
  isExpanded: boolean;
}) => (
  <div className={`leading-relaxed ${isExpanded ? '' : 'line-clamp-3'}`}>
    {complianceCriterion}
  </div>
));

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
  const [expandedRows, setExpandedRows] = useState<Record<string, ExpandedRowState>>({});
  const ruleLookup = useMemo(() => buildRuleLookup(catalogRules), [catalogRules]);
  const [remediationView, setRemediationView] = useState<{
    code: string;
    name: string;
    description: string | null;
    cmd: string | null;
    guidance: string | null;
    observedEvidence: string | null;
    complianceCriterion: string | null;
    rationale: string | null;
  } | null>(null);

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }, [sortField]);

  const toggleValueExpansion = useCallback((rowKey: string) => {
    setExpandedRows((prev) => {
      const current = prev[rowKey] ?? { description: false, values: false };
      return {
        ...prev,
        [rowKey]: { ...current, values: !current.values },
      };
    });
  }, []);

  const toggleRowAccordion = useCallback((rowKey: string) => {
    setExpandedRows((prev) => {
      const current = prev[rowKey] ?? { description: false, values: false };
      return {
        ...prev,
        [rowKey]: { ...current, description: !current.description },
      };
    });
  }, []);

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
      processedFindings.map((finding) => {
        const matchedRule = findRuleInLookup(ruleLookup, finding);
        const ruleCode = getFindingRuleCode(finding);
        const ruleName = finding.rule_name || matchedRule?.name || ruleCode;
        const ruleDescription =
          finding.rule_description?.trim() || matchedRule?.description?.trim() || null;
        const ruleDesc = ruleDescription || 'Sin descripción disponible';
        const evidenceGroups = mergeEvidenceGroups(
          (finding.details?.evidence ?? []).filter(isEvidenceGroup)
        );
        const technicalEvidence = finding.technical_evidence?.trim();
        const collectionSummary = finding.is_collection &&
          /^Resultado de la evaluación de la colección:/i.test(technicalEvidence || '');
        const legacyEvidence = addObservedValueSpacing(
          (collectionSummary ? null : technicalEvidence) ||
            finding.current_value?.trim() ||
            (finding.is_collection
              ? 'No se registraron valores observados para esta colección.'
              : 'No disponible')
        );
        const observedEvidence = evidenceGroups.length
          ? formatEvidenceGroups(evidenceGroups)
          : legacyEvidence;
        const remediationCriterion =
          finding.compliance_criterion?.trim() ||
          matchedRule?.compliance_criterion?.trim() ||
          finding.expected_value?.trim() ||
          'No disponible';
        const remediationDescription =
          remediationCriterion === 'No disponible'
            ? finding.rule_description?.trim() || null
            : null;
        const structuredExpectedValues = formatExpectedValues(evidenceGroups);
        const expectedValueFallback = finding.expected_value
          ?.trim()
          .replace(
            /\s*\(\s*\d+\s*\/\s*\d+\s+conformes\s*\)\s*$/i,
            ''
          );
        const criterionParts = [
          finding.compliance_criterion?.trim() ||
            matchedRule?.compliance_criterion?.trim(),
          structuredExpectedValues,
          expectedValueFallback,
          (finding.is_collection ? finding.rule_description?.trim() : null) ||
            matchedRule?.description?.trim(),
        ].filter((value): value is string => !!value);
        const uniqueCriterionParts = [
          ...new Set(criterionParts.map((value) => value.trim()).filter(Boolean)),
        ];
        const complianceCriterion = uniqueCriterionParts.length
          ? uniqueCriterionParts.join('\n')
          : 'No disponible';

        return {
          finding,
          ruleCode,
          ruleName,
          ruleDesc,
          evidenceGroups,
          legacyEvidence,
          observedEvidence,
          remediationCriterion,
          complianceCriterion,
          findingRationale:
            finding.rationale?.trim() ||
            finding.rule_rationale?.trim() ||
            matchedRule?.rationale?.trim() ||
            'No disponible',
          remediationGuidance: finding.remediation?.trim() || null,
          remediationCommand: finding.remediation_cmd?.trim() || null,
          remediationDescription,
          findingPartitionName: finding.partition_name ?? partitionName,
          ruleScope: finding.scope || matchedRule?.scope || 'No disponible',
          severity: finding.severity,
        };
      }),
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
                onClick={() => handleSort('rule_id')}
                className="px-3 py-2 cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Regla / ID</span>
                  {sortField === 'rule_id' && (
                    <span className="text-brand font-bold">
                      {sortDirection === 'asc' ? '▲' : '▼'}
                    </span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-3 py-2">Ámbito / Partición</th>
              <th
                scope="col"
                onClick={() => handleSort('status')}
                className="px-3 py-2 cursor-pointer hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-1">
                  <span>Estado</span>
                  {sortField === 'status' && (
                    <span className="text-brand font-bold">
                      {sortDirection === 'asc' ? '▲' : '▼'}
                    </span>
                  )}
                </div>
              </th>
              <th scope="col" className="px-3 py-2">Severidad</th>
              <th scope="col" className="px-3 py-2">Cumplimiento</th>
              <th scope="col" className="px-3 py-2">Resultado observado</th>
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
                evidenceGroups,
                legacyEvidence,
                observedEvidence,
                remediationCriterion,
                complianceCriterion,
                findingRationale,
                remediationGuidance,
                remediationCommand,
                remediationDescription,
                findingPartitionName,
                ruleScope,
                severity,
              } = row;
              const rowKey = `${row.finding.partition_id ?? row.finding.partition_name ?? 'global'}-${row.finding.rule_id ?? row.ruleCode}`;
              const isExpanded = expandedRows[rowKey]?.description ?? false;
              const isValueExpanded = expandedRows[rowKey]?.values ?? false;

              return (
                <React.Fragment key={rowKey}>
                  <tr className={`transition-colors ${FINDING_ROW_CLASSES[finding.status]}`}>
                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <button
                        onClick={() => toggleRowAccordion(rowKey)}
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
                        SEVERITY_TEXT_CLASSES[severity] || 'text-secondary'
                      }`}>
                        {SEVERITY_LABELS[severity] || 'No disponible'}
                      </span>
                    </td>

                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      <span
                        className={`font-mono text-xs font-bold ${
                          finding.status === 'PASSED'
                            ? 'text-green-700 dark:text-green-300'
                            : finding.status === 'PARTIAL'
                            ? 'text-amber-600 dark:text-amber-300'
                            : finding.status === 'NOT_APPLICABLE'
                            ? 'text-secondary'
                            : 'text-red-600 dark:text-red-300'
                        }`}
                      >
                        {finding.status === 'NOT_APPLICABLE' ? 'N/A' : `${Math.round(finding.compliance_score)}%`}
                      </span>
                    </td>

                    <td
                      onClick={() => toggleValueExpansion(rowKey)}
                      className="px-3 py-2 align-top font-mono text-[11px] text-foreground max-w-xs break-words whitespace-pre-wrap cursor-pointer"
                      title="Haz clic para alternar vista completa"
                    >
                      <ObservedEvidenceCell
                        evidenceGroups={evidenceGroups}
                        legacyEvidence={legacyEvidence}
                        isExpanded={isValueExpanded}
                      />
                    </td>

                    <td
                      onClick={() => toggleValueExpansion(rowKey)}
                      className="px-3 py-2 align-top font-mono text-[11px] text-secondary max-w-xs break-words whitespace-pre-wrap cursor-pointer"
                      title="Haz clic para alternar vista completa"
                    >
                      <ComplianceCriterionCell
                        complianceCriterion={complianceCriterion}
                        isExpanded={isValueExpanded}
                      />
                    </td>

                    <td className="px-3 py-2 align-top text-right whitespace-nowrap">
                      {finding.status !== 'PASSED' &&
                        finding.status !== 'NOT_APPLICABLE' &&
                        (remediationCommand || remediationGuidance) && (
                          <button
                            onClick={() =>
                              setRemediationView({
                                code: ruleCode,
                                name: ruleName,
                                description: remediationDescription,
                                cmd: remediationCommand,
                                guidance: remediationGuidance,
                                observedEvidence:
                                  observedEvidence !== 'No disponible'
                                    ? observedEvidence
                                    : null,
                                complianceCriterion: remediationCriterion !== 'No disponible' ? remediationCriterion : null,
                                rationale: findingRationale !== 'No disponible' ? findingRationale : null,
                              })
                            }
                            className="ml-auto cursor-pointer text-xs font-medium text-secondary transition-colors hover:text-foreground hover:font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            Remediación
                          </button>
                        )}
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-canvas">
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

      {remediationView && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setRemediationView(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-surface border border-ui rounded-xl shadow-lg w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h4 className="font-bold text-brand text-sm">
                <span className="font-mono text-brand mr-2">{remediationView.code}</span>
                {remediationView.name}
              </h4>
              <button
                onClick={() => setRemediationView(null)}
                className="text-secondary hover:text-foreground cursor-pointer"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            {remediationView.description && (
              <p className="text-foreground leading-relaxed text-xs">
                {remediationView.description}
              </p>
            )}
            {remediationView.complianceCriterion && (
              <p className="text-foreground leading-relaxed text-xs">
                <span className="font-semibold">Criterio de cumplimiento: </span>
                {remediationView.complianceCriterion}
              </p>
            )}
            {remediationView.observedEvidence && (
              <p className="text-foreground leading-relaxed text-xs whitespace-pre-wrap">
                <span className="font-semibold">Evidencia observada: </span>
                {remediationView.observedEvidence}
              </p>
            )}
            {remediationView.guidance && (
              <p className="text-foreground leading-relaxed text-xs whitespace-pre-wrap">
                {remediationView.guidance}
              </p>
            )}
            {remediationView.cmd && (
              <pre className="bg-code text-slate-100 rounded-lg p-3 font-mono text-xs whitespace-pre-wrap overflow-x-auto">
                {remediationView.cmd}
              </pre>
            )}
            {remediationView.rationale && (
              <p className="text-foreground leading-relaxed text-xs">
                <span className="font-semibold">Riesgo / propósito: </span>
                {remediationView.rationale}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};