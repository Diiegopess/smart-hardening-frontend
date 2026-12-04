import { describe, expect, it } from 'vitest';
import { findRuleForFinding, getFindingRuleCode } from '../utils/ruleOrdering';

const rules = [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', code: 'CIS-1' },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', code: 'CIS-2' },
];

describe('rule helpers for UUID-based findings', () => {
  it('prefers the rule code snapshot over the UUID', () => {
    expect(getFindingRuleCode({ rule_id: rules[0].id, rule_code: 'CIS-1' })).toBe('CIS-1');
    expect(getFindingRuleCode({ rule_id: null, rule_code: null })).toBe('');
  });

  it('matches by UUID first', () => {
    expect(findRuleForFinding(rules, { rule_id: rules[1].id, rule_code: 'CIS-1' })).toBe(rules[1]);
  });

  it('falls back to the code when the rule was deleted with its profile', () => {
    expect(findRuleForFinding(rules, { rule_id: null, rule_code: 'CIS-2' })).toBe(rules[1]);
    expect(findRuleForFinding(rules, { rule_id: null, rule_code: 'CIS-9' })).toBeUndefined();
  });
});
