// src/domains/hardening/components/RuleJsonEditorModal.tsx

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileJson, Upload, X } from 'lucide-react';
import { parseApiError } from '../../../shared/utils/errorHandler';
import type { HardeningRuleItem } from '../hardening.types';
import { hardeningService } from '../hardeningService';

interface RuleJsonEditorModalProps {
  isOpen: boolean;
  /** Perfil al que se asocia la regla cuando se importa una nueva. */
  profileId: string;
  /** Si se define, edita la regla existente (PUT); si no, importa una nueva (POST). */
  ruleId: string | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}

const TEMPLATE: HardeningRuleItem = {
  rule_id: 'CUSTOM-001',
  title: 'Nueva regla',
  description: '',
  severity: 'MEDIUM',
  scope: 'GLOBAL',
  target_endpoint: 'system/global',
  condition: {
    type: 'single_record',
    target_path: 'results',
    checks: [{ field: 'admintimeout', operator: 'lte', value: 10 }],
  },
  remediation: '',
  rationale: '',
};

const EditorBody: React.FC<Omit<RuleJsonEditorModalProps, 'isOpen'>> = ({
  profileId,
  ruleId,
  onClose,
  onSaved,
}) => {
  const isEdit = ruleId !== null;
  const [text, setText] = useState(isEdit ? '' : JSON.stringify(TEMPLATE, null, 2));
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ruleCode, setRuleCode] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ruleId) return;
    let cancelled = false;
    hardeningService
      .getRuleDetail(ruleId)
      .then((detail) => {
        if (cancelled) return;
        const {
          id: _id,
          profile_id: _profileId,
          is_enabled: _isEnabled,
          ...rule
        } = detail;
        void _id;
        void _profileId;
        void _isEnabled;
        setRuleCode(rule.rule_id);
        setText(JSON.stringify(rule, null, 2));
      })
      .catch((err: unknown) => {
        if (!cancelled) setServerError(parseApiError(err).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ruleId]);

  const syntax = useMemo<{ parsed: HardeningRuleItem | null; error: string | null }>(() => {
    if (!text.trim()) return { parsed: null, error: 'El JSON está vacío.' };
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { parsed: null, error: 'El JSON debe ser un objeto de regla.' };
      }
      return { parsed: parsed as HardeningRuleItem, error: null };
    } catch (err: unknown) {
      return { parsed: null, error: err instanceof Error ? err.message : 'JSON inválido.' };
    }
  }, [text]);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      setServerError('Solo se admiten archivos con extensión .json.');
      return;
    }
    setServerError(null);
    setText(await file.text());
  };

  const handleSubmit = async () => {
    if (!syntax.parsed) return;
    setSaving(true);
    setServerError(null);
    try {
      if (ruleId) {
        await hardeningService.updateRule(ruleId, syntax.parsed);
      } else {
        await hardeningService.importRule(profileId, syntax.parsed);
      }
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setServerError(parseApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center p-5 border-b border-ui">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand/10">
              <FileJson className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h3 className="font-bold text-brand leading-tight">
                {isEdit
                  ? `Editar regla ${ruleCode ? `${ruleCode} ` : ''}(JSON)`
                  : 'Importar regla (JSON)'}
              </h3>
              <p className="text-xs text-secondary">
                {isEdit
                  ? 'El rule_id es el código de la regla y no puede repetirse dentro del perfil.'
                  : 'La regla se agregará al perfil seleccionado.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-secondary hover:text-secondary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void readFile(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex items-center justify-center gap-2 border-2 border-dashed py-4 text-sm cursor-pointer transition-colors ${
              dragging
                ? 'border-brand bg-brand/5 text-brand'
                : 'border-ui text-secondary hover:border-ui'
            }`}
          >
            <Upload className="w-4 h-4" />
            Arrastra un archivo .json aquí o haz clic para seleccionarlo
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void readFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={loading || saving}
            spellCheck={false}
            placeholder={loading ? 'Cargando regla...' : ''}
            className={`w-full h-80 bg-code text-slate-200 font-mono text-xs p-3 border rounded-md focus:outline-none focus:ring-2 ${
              syntax.error
                ? 'border-rose-400 focus:ring-rose-400'
                : 'border-emerald-400 focus:ring-emerald-400'
            }`}
          />

          <div className="flex justify-between items-center text-xs">
            {syntax.error ? (
              <span className="text-rose-600 font-medium">JSON inválido: {syntax.error}</span>
            ) : (
              <span className="text-emerald-600 font-medium">JSON válido</span>
            )}
            <button
              type="button"
              onClick={() => syntax.parsed && setText(JSON.stringify(syntax.parsed, null, 2))}
              disabled={!syntax.parsed}
              className="text-brand hover:underline disabled:opacity-40 cursor-pointer"
            >
              Formatear
            </button>
          </div>

          {serverError && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {serverError}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 p-4 bg-canvas border-t border-ui">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 border border-ui rounded-md text-sm font-medium text-foreground bg-surface hover:bg-canvas cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!syntax.parsed || saving || loading}
            className="px-4 py-2 bg-brand text-white rounded-md text-sm font-medium hover:bg-brand-hover cursor-pointer disabled:opacity-50 transition-colors"
          >
            {saving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Importar'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const RuleJsonEditorModal: React.FC<RuleJsonEditorModalProps> = ({ isOpen, ...rest }) => {
  if (!isOpen) return null;
  return <EditorBody key={rest.ruleId ?? 'new'} {...rest} />;
};
