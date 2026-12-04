import { RuleSeverity, type Finding, type RuleCatalogItem } from '../hardening.types';
import { findRuleInLookup, type RuleLookup } from './ruleOrdering';

export const enrichFindings = (
  findings: Finding[],
  ruleLookup: RuleLookup<RuleCatalogItem>,
): Finding[] =>
  findings.map((finding) => {
    const matchedRule = findRuleInLookup(ruleLookup, finding);

    return {
      ...finding,
      compliance_score:
        finding.compliance_score ??
        (finding.status === 'PASSED' ? 100 : finding.status === 'PARTIAL' ? 50 : 0),
      rule_name: finding.rule_name || matchedRule?.name || finding.rule_code || finding.rule_id || '',
      category: finding.category || matchedRule?.category || 'General',
      severity: finding.severity || matchedRule?.default_severity || RuleSeverity.MEDIUM,
    };
  });
