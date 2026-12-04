// src/domains/hardening/utils/hardeningUi.ts

import type {
  FindingStatus,
  HardeningProfile,
  ProfileListFilter,
  RuleSeverity,
} from '../hardening.types';

/** Espejo de `HardeningProfile.is_system_profile` del backend (profile_type == SYSTEM). */
export const isSystemProfile = (profile: Pick<HardeningProfile, 'profile_type'>): boolean =>
  profile.profile_type === 'SYSTEM';

export const matchesProfileFilter = (
  profile: Pick<HardeningProfile, 'profile_type'>,
  filter: ProfileListFilter
): boolean => (filter === 'system') === isSystemProfile(profile);

export const SEVERITY_TEXT_CLASSES: Record<string, string> = {
  CRITICAL: 'text-red-800 dark:text-red-300',
  HIGH: 'text-orange-800 dark:text-orange-300',
  MEDIUM: 'text-amber-600 dark:text-amber-300',
  LOW: 'text-blue-800 dark:text-blue-300',
};

export const SEVERITY_BADGE_CLASSES: Record<string, string> = {
  CRITICAL: `bg-red-100 dark:bg-red-950/50 ${SEVERITY_TEXT_CLASSES.CRITICAL} border-red-200 dark:border-red-800`,
  HIGH: `bg-orange-100 dark:bg-orange-950/50 ${SEVERITY_TEXT_CLASSES.HIGH} border-orange-200 dark:border-orange-800`,
  MEDIUM: `bg-amber-100 dark:bg-amber-950/50 ${SEVERITY_TEXT_CLASSES.MEDIUM} border-amber-200 dark:border-amber-800`,
  LOW: `bg-blue-100 dark:bg-blue-950/50 ${SEVERITY_TEXT_CLASSES.LOW} border-blue-200 dark:border-blue-800`,
};

export const SEVERITY_LABELS: Record<RuleSeverity, string> = {
  CRITICAL: 'Crítico',
  HIGH: 'Alto',
  MEDIUM: 'Medio',
  LOW: 'Bajo',
};

export const STATUS_BADGE_CLASSES: Record<FindingStatus | string, string> = {
  PASSED: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  PARTIAL: 'bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  FAILED: 'bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  NOT_APPLICABLE: 'bg-muted text-secondary border-ui',
};

export const STATUS_TEXT_CLASSES: Record<FindingStatus, string> = {
  PASSED: 'text-emerald-800 dark:text-emerald-300',
  PARTIAL: 'text-amber-600 dark:text-amber-300',
  FAILED: 'text-rose-800 dark:text-rose-300',
  NOT_APPLICABLE: 'text-secondary',
};

export const STATUS_LABELS: Record<FindingStatus, string> = {
  PASSED: 'Cumple',
  PARTIAL: 'Parcial',
  FAILED: 'No cumple',
  NOT_APPLICABLE: 'No aplica',
};

export const resultScopeButtonClass = (active: boolean, partition = false): string =>
  `inline-flex items-center gap-1.5 bg-transparent px-3 py-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
    active
      ? partition ? 'font-bold text-purple-700 dark:text-accent' : 'font-bold text-brand'
      : partition ? 'text-purple-700 dark:text-accent' : 'text-secondary'
  }`;