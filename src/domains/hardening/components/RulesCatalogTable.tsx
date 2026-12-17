// src/domains/hardening/components/RulesCatalogTable.tsx

import React, { useMemo } from 'react';
import { Download, FileJson, Power, Trash2 } from 'lucide-react';
import ActionsMenu from '../../../shared/components/ActionsMenu';
import type { RuleCatalogItem } from '../hardening.types';
import { compareRuleIds } from '../utils/ruleOrdering';
import { SEVERITY_TEXT_CLASSES } from '../utils/hardeningUI';


interface RulesCatalogTableProps {
  rules?: RuleCatalogItem[];
  /** Recibe el UUID de la regla y el nuevo estado deseado. */
  onToggleRuleStatus?: (ruleId: string, enabled: boolean) => void | Promise<void>;
  onViewRuleJson?: (rule: RuleCatalogItem) => void;
  onExportRule?: (rule: RuleCatalogItem) => void | Promise<void>;
  onDeleteRule?: (rule: RuleCatalogItem) => void;
  /** Solo los perfiles CUSTOM permiten eliminar reglas. */
  canDeleteRules?: boolean;
  busy?: boolean;
}

const isRuleEnabled = (rule: Pick<RuleCatalogItem, 'is_enabled'>): boolean =>
  rule.is_enabled !== false;

export const RulesCatalogTable: React.FC<RulesCatalogTableProps> = ({
  rules = [],
  onToggleRuleStatus,
  onViewRuleJson,
  onExportRule,
  onDeleteRule,
  canDeleteRules = false,
  busy = false,
}) => {
  const sortedRules = useMemo(
    () => [...rules].sort((a, b) => compareRuleIds(a.code, b.code)),
    [rules]
  );

  const showDelete = canDeleteRules && Boolean(onDeleteRule);
  const showActions = Boolean(onToggleRuleStatus || onViewRuleJson || onExportRule || showDelete);

  if (sortedRules.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed border-ui bg-surface">
        <p className="text-sm font-medium text-secondary">No hay reglas registradas para este perfil o filtro.</p>
        <p className="text-xs text-secondary mt-1">Importa una regla o selecciona otro perfil.</p>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Reglas del perfil"
      tabIndex={0}
      className="overflow-x-auto border border-ui focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
    >
      <table className="w-full text-left text-xs">
        <thead className="bg-muted text-brand uppercase font-bold border-b border-ui">
          <tr>
            <th scope="col" className="py-3 px-4">ID Regla</th>
            <th scope="col" className="py-3 px-4">Nombre / Descripción</th>
            <th scope="col" className="py-3 px-4">Estándar</th>
            <th scope="col" className="py-3 px-4">Severidad</th>
            {showActions && <th scope="col" className="py-3 px-4 text-right">Opciones</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-ui bg-surface">
          {sortedRules.map((rule) => {
            const enabled = isRuleEnabled(rule);
            const severity = rule.default_severity?.toUpperCase() || 'MEDIUM';

            return (
              <tr
                key={rule.id}
                data-testid={`rule-row-${rule.id}`}
                aria-disabled={!enabled || undefined}
                className={
                  enabled
                    ? 'hover:bg-canvas/60 transition-colors'
                    : 'opacity-60 grayscale bg-canvas text-secondary transition-colors'
                }
              >
                <td
                  className={`py-3 px-4 font-mono font-bold whitespace-nowrap ${
                    enabled ? 'text-brand' : 'text-secondary'
                  }`}
                >
                  {rule.code}
                </td>
                <td className="py-3 px-4 max-w-xs sm:max-w-md">
                  <p className={`font-semibold ${enabled ? 'text-foreground' : 'text-secondary'}`}>
                    {rule.name}
                  </p>
                  {rule.description && (
                    <p
                      className="text-[11px] line-clamp-2 mt-0.5 text-secondary"
                      title={rule.description}
                    >
                      {rule.description}
                    </p>
                  )}
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <span className="font-semibold text-[11px] text-foreground">
                    {rule.standard || 'N/A'}
                  </span>
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <span
                    className={`font-bold text-[10px] uppercase ${
                      SEVERITY_TEXT_CLASSES[severity] || 'text-foreground'
                    }`}
                  >
                    {severity}
                  </span>
                </td>
                {showActions && (
                  <td className="py-3 px-4 whitespace-nowrap text-right">
                    <ActionsMenu label={`Opciones de la regla ${rule.code}`}>
                      {onViewRuleJson && (
                        <button
                          role="menuitem"
                          type="button"
                          aria-label={`Ver JSON de la regla ${rule.code}`}
                          onClick={() => onViewRuleJson(rule)}
                          className="text-brand"
                        >
                          <FileJson className="w-3 h-3" aria-hidden="true" /> Ver / editar JSON
                        </button>
                      )}
                      {onExportRule && (
                        <button
                          role="menuitem"
                          type="button"
                          aria-label={`Exportar regla ${rule.code}`}
                          onClick={() => void onExportRule(rule)}
                          className="text-brand"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" /> Exportar JSON
                        </button>
                      )}
                      {onToggleRuleStatus && (
                        <button
                          role="menuitem"
                          type="button"
                          disabled={busy}
                          aria-label={`${enabled ? 'Deshabilitar' : 'Habilitar'} regla ${rule.code}`}
                          onClick={() => void onToggleRuleStatus(rule.id, !enabled)}
                          className={enabled ? 'text-amber-700' : 'text-emerald-700'}
                        >
                          <Power className="w-3 h-3" aria-hidden="true" />
                          {enabled ? 'Deshabilitar' : 'Habilitar'}
                        </button>
                      )}
                      {showDelete && (
                        <div className="mt-1 border-t border-ui pt-1">
                          <button
                            role="menuitem"
                            type="button"
                            aria-label={`Eliminar regla ${rule.code}`}
                            disabled={busy}
                            onClick={() => onDeleteRule?.(rule)}
                            className="text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" /> Eliminar
                          </button>
                        </div>
                      )}
                    </ActionsMenu>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
