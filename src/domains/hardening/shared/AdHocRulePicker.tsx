// src/domains/hardening/shared/AdHocRulePicker.tsx

import React, { useMemo } from 'react';
import type { RuleCatalogItem } from '../hardening.types';
import { compareRuleIds } from '../utils/ruleOrdering';

interface AdHocRulePickerProps {
  catalogRules: RuleCatalogItem[];
  selectedRules: RuleCatalogItem[];
  enabled: boolean;
  onAddRule: (rule: RuleCatalogItem) => void;
  onRemoveRule: (rule: RuleCatalogItem) => void;
}

export const AdHocRulePicker: React.FC<AdHocRulePickerProps> = ({
  catalogRules = [],
  selectedRules = [],
  enabled,
  onAddRule,
  onRemoveRule,
}) => {
  const availableRules = useMemo(() => {
    if (selectedRules.length === 0) return catalogRules;
    const selectedIds = new Set(
      selectedRules.map((rule) => rule.id)
    );
    return catalogRules
      .filter((rule) => !selectedIds.has(rule.id))
      .sort((a, b) => compareRuleIds(a.code, b.code));
  }, [catalogRules, selectedRules]);

  const groupedAvailableRules = useMemo(() => {
    const groups: Record<string, RuleCatalogItem[]> = {};
    availableRules.forEach((rule) => {
      const stdKey = rule.standard || 'OTROS';
      if (!groups[stdKey]) groups[stdKey] = [];
      groups[stdKey].push(rule);
    });
    return groups;
  }, [availableRules]);

  if (!enabled) {
    return (
      <div className="p-8 bg-surface border border-ui text-center text-secondary text-sm">
        Selecciona primero un dispositivo y su ámbito para cargar las reglas aplicables.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* COLUMNA IZQUIERDA: Reglas Seleccionadas */}
      <div className="bg-surface border border-ui p-4 sm:p-6 space-y-4 shadow-sm">
        <div className="flex justify-between items-center border-b border-ui pb-3">
          <div>
            <h3 className="text-base font-bold text-brand">
              Reglas Seleccionadas ({selectedRules.length})
            </h3>
            <p className="text-xs text-secondary">
              Haz clic en una regla para eliminarla del escaneo ad-hoc.
            </p>
          </div>
          <span className="text-brand font-bold text-xs">
            {selectedRules.length} Reglas
          </span>
        </div>

        <div className="min-h-[300px] max-h-[420px] overflow-y-auto space-y-2 border-2 border-dashed border-ui p-3 bg-canvas">
          {selectedRules.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-secondary p-6">
              <span className="text-3xl mb-2">📥</span>
              <p className="text-sm font-medium">Sin reglas seleccionadas</p>
              <p className="text-xs">
                Haz clic en las reglas del panel derecho para agregarlas a la evaluación.
              </p>
            </div>
          ) : (
            [...selectedRules]
              .sort((a, b) => compareRuleIds(a.code, b.code))
              .map((rule) => (
                <div
                  key={rule.id}
                  onClick={() => onRemoveRule(rule)}
                  className="p-3 bg-surface border border-brand/20 hover:border-red-300 shadow-sm flex justify-between items-center cursor-pointer transition-all hover:bg-red-50/40 group"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-xs text-brand">
                      {rule.code}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-foreground">{rule.name}</p>
                      <span className="text-[10px] text-secondary uppercase font-medium">
                        {rule.standard}
                        {rule.profile_name ? ` · ${rule.profile_name}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs text-secondary group-hover:text-red-600 font-bold px-2">
                    ✕
                  </span>
                </div>
              ))
          )}
        </div>
      </div>

      {/* COLUMNA DERECHA: Catálogo Agrupado */}
      <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
        {Object.keys(groupedAvailableRules).length === 0 ? (
          <div className="p-8 bg-surface border border-ui text-center text-secondary text-sm">
            No hay más reglas disponibles en el catálogo.
          </div>
        ) : (
          Object.entries(groupedAvailableRules).map(([groupTitle, rulesGroup]) => (
            <div
              key={groupTitle}
              className="bg-surface border border-ui p-4 space-y-2 shadow-sm"
            >
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex justify-between">
                <span>{groupTitle}</span>
                <span className="text-secondary font-normal">({rulesGroup.length})</span>
              </h4>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {[...rulesGroup]
                  .sort((a, b) => compareRuleIds(a.code, b.code))
                  .map((rule) => (
                    <div
                      key={rule.id}
                      onClick={() => onAddRule(rule)}
                      className="p-2 bg-canvas hover:bg-brand/5 border border-ui hover:border-brand/20 flex justify-between items-center cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-foreground">
                          {rule.code}
                        </span>
                        <span
                          className="text-xs text-secondary truncate max-w-[240px]"
                          title={rule.profile_name ? `Perfil: ${rule.profile_name}` : undefined}
                        >
                          {rule.name}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-brand">+</span>
                    </div>
                  ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};