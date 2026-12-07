import type { Finding, RuleCatalogItem } from '../hardening.types';
import { findRuleInLookup, type RuleLookup } from './ruleOrdering';

export const enrichFindings = (
  findings: Finding[],
  ruleLookup: RuleLookup<RuleCatalogItem>,
): Finding[] =>
  findings.map((finding) => {
    const matchedRule = findRuleInLookup(ruleLookup, finding);

    return {
      ...finding,
      rule_name: finding.rule_name || matchedRule?.name || finding.rule_code || finding.rule_id || '',
      category: finding.category || matchedRule?.category || 'General',
    };
  });
