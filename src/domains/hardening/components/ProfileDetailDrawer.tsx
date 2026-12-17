// src/domains/hardening/components/ProfileDetailDrawer.tsx

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { parseApiError } from '../../../shared/utils/errorHandler';
import { RuleScope, RuleSeverity } from '../hardening.types';
import type { HardeningProfileDetail, HardeningRuleDetail } from '../hardening.types';
import { hardeningService } from '../hardeningService';
import { compareRuleIds } from '../utils/ruleOrdering';
import { SEVERITY_TEXT_CLASSES } from '../utils/hardeningUI';

interface ProfileDetailDrawerProps {
  isOpen: boolean;
  profileId: string | null;
  onClose: () => void;
}

const collectOperators = (condition: Record<string, unknown>): string[] => {
  const found = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (node && typeof node === 'object') {
      Object.entries(node as Record<string, unknown>).forEach(([key, value]) => {
        if ((key === 'operator' || key === 'logic') && typeof value === 'string') {
          found.add(value);
        }
        visit(value);
      });
    }
  };
  visit(condition);
  return Array.from(found);
};

const DrawerBody: React.FC<{ profileId: string; onClose: () => void }> = ({
  profileId,
  onClose,
}) => {
  const [detail, setDetail] = useState<HardeningProfileDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<string>('ALL');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    hardeningService
      .getProfileDetail(profileId)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(parseApiError(err).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const filteredRules = useMemo<HardeningRuleDetail[]>(() => {
    const needle = query.trim().toLowerCase();
    return [...(detail?.rules ?? [])]
      .filter((rule) => severityFilter === 'ALL' || rule.severity === severityFilter)
      .filter((rule) => scopeFilter === 'ALL' || rule.scope === scopeFilter)
      .filter(
        (rule) =>
          !needle ||
          rule.id.toLowerCase().includes(needle) ||
          rule.title.toLowerCase().includes(needle)
      )
      .sort((a, b) => compareRuleIds(a.id, b.id));
  }, [detail, query, severityFilter, scopeFilter]);

  const toggle = (ruleId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) next.delete(ruleId);
      else next.add(ruleId);
      return next;
    });

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
      <div className="bg-surface h-full w-full max-w-4xl border-l border-ui shadow-lg flex flex-col">
        <div className="flex justify-between items-start p-5 border-b border-ui">
          <div>
            <h3 className="font-bold text-brand text-lg">
              {detail?.name ?? 'Detalle del perfil'}
            </h3>
            {detail && (
              <p className="text-xs text-secondary font-mono">{detail.code ?? detail.standard}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-secondary hover:text-secondary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && <p className="text-sm text-secondary">Cargando perfil...</p>}
          {error && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {detail && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-surface border border-ui p-3">
                  <p className="text-secondary font-medium">Estándar / Categoría</p>
                  <p className="font-bold text-foreground uppercase">{detail.category}</p>
                </div>
                <div className="bg-surface border border-ui p-3">
                  <p className="text-secondary font-medium">Plataforma destino</p>
                  <p className="font-bold text-foreground">{detail.target_platform}</p>
                </div>
                <div className="bg-surface border border-ui p-3">
                  <p className="text-secondary font-medium">Versión</p>
                  <p className="font-bold text-foreground font-mono">{detail.version}</p>
                </div>
                <div className="bg-surface border border-ui p-3">
                  <p className="text-secondary font-medium">Reglas</p>
                  <p className="font-bold text-foreground">{detail.rules.length}</p>
                </div>
              </div>
              {detail.description && <p className="text-sm text-secondary">{detail.description}</p>}

              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-secondary absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar por ID o título..."
                    className="w-full pl-9 pr-3 py-2 border border-ui rounded-md text-sm focus:ring-2 focus:ring-brand focus:outline-none"
                  />
                </div>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="px-3 py-2 border border-ui rounded-md text-sm bg-surface"
                >
                  <option value="ALL">Toda severidad</option>
                  {Object.values(RuleSeverity).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="px-3 py-2 border border-ui rounded-md text-sm bg-surface"
                >
                  <option value="ALL">Todo ámbito</option>
                  {Object.values(RuleScope).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border border-ui divide-y divide-ui">
                {filteredRules.length === 0 && (
                  <p className="p-4 text-sm text-secondary">Ninguna regla coincide con los filtros.</p>
                )}
                {filteredRules.map((rule) => {
                  const isExpanded = expanded.has(rule.database_id);
                  const operators = collectOperators({ checks: rule.checks, logic: rule.logic });
                  return (
                    <div key={rule.database_id}>
                      <button
                        type="button"
                        onClick={() => toggle(rule.database_id)}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-canvas cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-secondary shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-secondary shrink-0" />
                        )}
                        <span className="font-mono font-bold text-brand text-xs whitespace-nowrap">
                          {rule.id}
                        </span>
                        <span className="flex-1 text-xs font-semibold text-foreground">{rule.title}</span>
                        <span className="text-[10px] font-bold text-secondary uppercase">{rule.scope}</span>
                        <span
                          className={`font-bold text-[10px] ${
                            SEVERITY_TEXT_CLASSES[rule.severity] || 'text-foreground'
                          }`}
                        >
                          {rule.severity}
                        </span>
                        {rule.is_enabled === false && (
                          <span className="font-bold text-[10px] uppercase text-amber-700">
                            DESHABILITADA
                          </span>
                        )}
                      </button>
                      {isExpanded && (
                        <div className="px-11 pb-4 space-y-3 text-xs text-foreground">
                          {rule.description && <p>{rule.description}</p>}
                          <p>
                            <span className="font-semibold text-secondary">Endpoint objetivo: </span>
                            <span className="font-mono text-purple-700 dark:text-secondary">{rule.entity}</span>
                          </p>
                          <p>
                            <span className="font-semibold text-secondary">Operador lógico: </span>
                            <span className="font-mono">{operators.join(', ') || '—'}</span>
                          </p>
                          {rule.rationale && (
                            <p>
                              <span className="font-semibold text-secondary">Justificación: </span>
                              {rule.rationale}
                            </p>
                          )}
                          {rule.remediation && (
                            <div>
                              <p className="font-semibold text-secondary mb-1">Remediación</p>
                              <pre className="bg-code text-slate-200 font-mono rounded-md p-3 overflow-x-auto whitespace-pre-wrap">
                                {rule.remediation}
                              </pre>
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-secondary mb-1">Condición</p>
                            <pre className="bg-code text-slate-200 font-mono border border-ui rounded-md p-3 overflow-x-auto">
                              {JSON.stringify(rule.checks, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const ProfileDetailDrawer: React.FC<ProfileDetailDrawerProps> = ({
  isOpen,
  profileId,
  onClose,
}) => {
  if (!isOpen || !profileId) return null;
  return <DrawerBody key={profileId} profileId={profileId} onClose={onClose} />;
};

export default ProfileDetailDrawer;
