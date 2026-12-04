import { describe, expect, it } from 'vitest';
import {
  filterAdHocRules,
  isAdHocRuleSelectionEnabled,
  selectApplicableAdHocRules,
} from '../utils/adHocRules';
import type { RuleCatalogItem } from '../hardening.types';

const rules: RuleCatalogItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    code: 'CIS-VDOM-1',
    name: 'VDOM rule',
    description: null,
    category: 'SYSTEM',
    standard: 'CIS',
    default_severity: null,
    scope: 'VDOM',
    target_entity: 'system/global',
    is_enabled: true,
    compatibility: { min_version: '7.0.0', max_version: '7.4.9' },
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    code: 'BP-VDOM-1',
    name: 'Best-practice VDOM rule',
    description: null,
    category: 'SYSTEM',
    standard: 'FORTINET_BP',
    default_severity: null,
    scope: 'VDOM',
    target_entity: 'system/global',
    is_enabled: true,
    compatibility: { min_version: '7.2.0' },
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    code: 'CIS-GLOBAL-1',
    name: 'Global rule',
    description: null,
    category: 'SYSTEM',
    standard: 'CIS',
    default_severity: null,
    scope: 'GLOBAL',
    target_entity: 'system/global',
    is_enabled: true,
    compatibility: {},
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    code: 'CIS-OLD-1',
    name: 'Too new for this device',
    description: null,
    category: 'SYSTEM',
    standard: 'CIS',
    default_severity: null,
    scope: 'VDOM',
    target_entity: 'system/global',
    is_enabled: true,
    compatibility: { min_version: '7.4.0' },
  },
];

describe('Ad-hoc rule compatibility', () => {
  it('does not enable rule selection before choosing a device', () => {
    expect(
      isAdHocRuleSelectionEnabled({
        selectedDeviceId: '',
        deviceFound: false,
        hasVdom: false,
        loadingPartitions: false,
        selectedPartition: '',
        hasBackupFile: false,
      })
    ).toBe(false);
  });

  it('waits for a VDOM device scope to finish loading before enabling rules', () => {
    const state = {
      selectedDeviceId: 'device-1',
      deviceFound: true,
      hasVdom: true,
      loadingPartitions: true,
      selectedPartition: '',
      hasBackupFile: false,
    };

    expect(isAdHocRuleSelectionEnabled(state)).toBe(false);
    expect(
      isAdHocRuleSelectionEnabled({
        ...state,
        loadingPartitions: false,
        selectedPartition: '__FULL_DEVICE__',
      })
    ).toBe(true);
  });

  it('requires device FortiOS version bounds and includes rules from distinct standards', () => {
    const applicable = filterAdHocRules(rules, 'VDOM', 'v7.2.8 build123');

    expect(applicable.map((rule) => rule.code)).toEqual([
      'CIS-VDOM-1',
      'BP-VDOM-1',
    ]);
    expect(new Set(applicable.map((rule) => rule.standard))).toEqual(
      new Set(['CIS', 'FORTINET_BP'])
    );
  });

  it('returns only global rules for global scope', () => {
    expect(filterAdHocRules(rules, 'GLOBAL', '7.2.8').map((rule) => rule.code)).toEqual([
      'CIS-GLOBAL-1',
    ]);
  });

  it('returns the full catalog for full-device scope', () => {
    expect(filterAdHocRules(rules, 'FULL_DEVICE', '7.2.8')).toEqual(rules);
  });

  it('omits version-bounded rules when firmware is unknown or out of range', () => {
    expect(filterAdHocRules(rules, 'VDOM').map((rule) => rule.code)).toEqual([]);
    expect(filterAdHocRules(rules, 'VDOM', '6.4.15')).toEqual([]);
  });

  it('keeps selected rules from multiple standards while removing inapplicable rules', () => {
    const selected = [rules[0], rules[1], rules[3]];
    const available = filterAdHocRules(rules, 'VDOM', '7.2.8');

    expect(selectApplicableAdHocRules(selected, available).map((rule) => rule.code)).toEqual([
      'CIS-VDOM-1',
      'BP-VDOM-1',
    ]);
  });
});
