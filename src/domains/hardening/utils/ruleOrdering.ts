export interface RuleReference {
  id: string;
  code: string;
}

export interface RuleLookup<T extends RuleReference> {
  byId: ReadonlyMap<string, T>;
  byCode: ReadonlyMap<string, T>;
}

export const buildRuleLookup = <T extends RuleReference>(
  rules: readonly T[],
): RuleLookup<T> => {
  const byId = new Map<string, T>();
  const byCode = new Map<string, T>();

  rules.forEach((rule) => {
    byId.set(rule.id, rule);
    if (!byCode.has(rule.code)) byCode.set(rule.code, rule);
  });

  return { byId, byCode };
};

export const compareRuleIds = (left?: string | null, right?: string | null): number =>
  (left || '').localeCompare(right || '', undefined, {
    numeric: true,
    sensitivity: 'base',
  });

/** Código visible de la regla de un hallazgo; los hallazgos históricos pueden no tener UUID vivo. */
export const getFindingRuleCode = (finding: {
  rule_code?: string | null;
  rule_id?: string | null;
}): string => finding.rule_code || finding.rule_id || '';

/** Busca la regla del catálogo por UUID y, si ya no existe, por código. */
export const findRuleForFinding = <T extends { id: string; code: string }>(
  rules: readonly T[],
  finding: { rule_code?: string | null; rule_id?: string | null }
): T | undefined => findRuleInLookup(buildRuleLookup(rules), finding);

export const findRuleInLookup = <T extends RuleReference>(
  lookup: RuleLookup<T>,
  finding: { rule_code?: string | null; rule_id?: string | null },
): T | undefined =>
  (finding.rule_id ? lookup.byId.get(finding.rule_id) : undefined) ??
  lookup.byCode.get(getFindingRuleCode(finding));
