import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { Finding } from '../hardening.types';

export type AuditFindingFilter = 'ALL' | Finding['status'];

interface AuditResultsFilterContextValue {
  filterStatus: AuditFindingFilter;
  setFilterStatus: (status: AuditFindingFilter) => void;
}

const AuditResultsFilterContext = createContext<AuditResultsFilterContextValue | null>(null);

export function AuditResultsFilterProvider({ children }: { children: ReactNode }) {
  const [filterStatus, setFilterStatus] = useState<AuditFindingFilter>('ALL');

  return (
    <AuditResultsFilterContext.Provider value={{ filterStatus, setFilterStatus }}>
      {children}
    </AuditResultsFilterContext.Provider>
  );
}

export function useAuditResultsFilter() {
  return useContext(AuditResultsFilterContext);
}
