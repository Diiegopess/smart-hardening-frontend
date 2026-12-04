import type { RuleCatalogItem } from '../hardening.types';

export type AdHocRuleScope = 'GLOBAL' | 'VDOM' | 'FULL_DEVICE';

export interface AdHocRuleSelectionState {
  selectedDeviceId: string;
  deviceFound: boolean;
  hasVdom: boolean;
  loadingPartitions: boolean;
  selectedPartition: string;
  hasBackupFile: boolean;
}

export const isAdHocRuleSelectionEnabled = ({
  selectedDeviceId,
  deviceFound,
  hasVdom,
  loadingPartitions,
  selectedPartition,
  hasBackupFile,
}: AdHocRuleSelectionState): boolean =>
  hasBackupFile ||
  (!!selectedDeviceId &&
    deviceFound &&
    (!hasVdom || (!loadingPartitions && !!selectedPartition)));

const parseFortiOSVersion = (version: string): number[] | null => {
  const normalized = version.trim().replace(/^v/i, '').split(/[-,\s]/, 1)[0];
  if (!/^\d+(?:\.\d+){0,2}$/.test(normalized)) return null;
  return normalized.split('.').map(Number);
};

const compareFortiOSVersions = (left: string, right: string): number | null => {
  const leftParts = parseFortiOSVersion(left);
  const rightParts = parseFortiOSVersion(right);
  if (!leftParts || !rightParts) return null;

  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

export const filterAdHocRules = (
  catalogRules: RuleCatalogItem[],
  scope: AdHocRuleScope,
  firmwareVersion?: string
): RuleCatalogItem[] => {
  if (scope === 'FULL_DEVICE') return catalogRules;

  return catalogRules.filter((rule) => {
    const ruleScope = rule.scope?.toUpperCase();
    const scopeMatches =
      scope === 'GLOBAL'
        ? ['GLOBAL', 'SYSTEM', 'CHASSIS'].includes(ruleScope ?? '')
        : ['VDOM', 'TRAFFIC', 'PARTITION'].includes(ruleScope ?? '');
    if (!scopeMatches) return false;

    const minVersion = rule.compatibility?.min_version;
    const maxVersion = rule.compatibility?.max_version;
    const hasVersionBounds =
      (typeof minVersion === 'string' && minVersion.length > 0) ||
      (typeof maxVersion === 'string' && maxVersion.length > 0);
    if (!hasVersionBounds) return true;
    if (!firmwareVersion) return false;

    if (
      typeof minVersion === 'string' &&
      minVersion.length > 0 &&
      (compareFortiOSVersions(firmwareVersion, minVersion) ?? -1) < 0
    ) {
      return false;
    }
    if (
      typeof maxVersion === 'string' &&
      maxVersion.length > 0 &&
      (compareFortiOSVersions(firmwareVersion, maxVersion) ?? 1) > 0
    ) {
      return false;
    }
    return true;
  });
};

export const selectApplicableAdHocRules = (
  selectedRules: RuleCatalogItem[],
  availableRules: RuleCatalogItem[]
): RuleCatalogItem[] => {
  const availableIds = new Set(availableRules.map((rule) => rule.id));
  return selectedRules.filter((rule) => availableIds.has(rule.id));
};
