import type { Finding, RuleCatalogItem } from '../hardening.types';
import { findRuleInLookup, getFindingRuleCode, type RuleLookup } from './ruleOrdering';

export const prepareFindingPresentation = (
  finding: Finding,
  ruleLookup: RuleLookup<RuleCatalogItem>,
  partitionName?: string | null,
) => {
  const rule = findRuleInLookup(ruleLookup, finding);
  const ruleCode = getFindingRuleCode(finding);
  const result = finding.details?.summary?.trim()
    || finding.details?.finding_translation?.trim()
    || finding.reason?.trim()
    || '';
  const evidenceGroups = (finding.details?.evidence ?? [])
    .map((group) => ({
      ...group,
      observations: group.observations.filter(
        (observation) => observation.matched === true || observation.matched === false,
      ),
    }))
    .filter((group) => group.observations.length > 0);
  const evidenceSummary = finding.details?.evidence_summary;
  const fallbackEvidence = (finding.details?.evidence ?? []).flatMap((group) =>
    (group.observations ?? [])
      .filter((observation) => observation.matched === false)
      .map((observation) =>
        [group.subject?.trim(), observation.field, observation.observed]
          .filter(Boolean)
          .join(': '),
      ),
  ).filter(Boolean).join('\n\n');
  const evidence = evidenceGroups.length > 0
    ? ''
    : evidenceSummary?.trim()
      ? evidenceSummary
      : fallbackEvidence;

  const criterion = finding.expected_value?.trim() || null;
  const hasDefaultedFields = Object.keys(finding.defaulted_fields ?? {}).length > 0;
  const evidenceMatchesResult = Boolean(evidence.trim()) && evidence.trim() === result;
  return {
    finding,
    ruleCode,
    ruleName: finding.rule_name || rule?.name || ruleCode,
    ruleDesc: finding.rule_description?.trim() || rule?.description?.trim() || 'Sin descripción disponible',
    result: evidenceMatchesResult && hasDefaultedFields ? '' : result,
    evidence: evidenceMatchesResult && !hasDefaultedFields ? '' : evidence,
    evidenceGroups,
    hasDefaultedFields,
    criterion,
    rationale: finding.rule_rationale?.trim() || rule?.rationale?.trim() || null,
    remediationCommand: finding.remediation_cmd?.trim() || null,
    remediationDescription: criterion ? null : finding.rule_description?.trim() || null,
    findingPartitionName: finding.partition_name ?? partitionName,
    ruleScope: finding.scope || rule?.scope || 'No disponible',
  };
};
