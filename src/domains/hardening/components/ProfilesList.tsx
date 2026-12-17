// src/domains/hardening/components/ProfilesList.tsx

import React, { useMemo, useState } from 'react';
import { Download, Eye, FileJson, Plus, Power, Trash2, Upload } from 'lucide-react';
import ActionsMenu from '../../../shared/components/ActionsMenu';
import { parseApiError } from '../../../shared/utils/errorHandler';
import type { HardeningProfile, ProfileListFilter } from '../hardening.types';
import { hardeningService } from '../hardeningService';
import { ProfileDetailDrawer } from './ProfileDetailDrawer';
import { RuleJsonEditorModal } from './RuleJsonEditorModal';
import { ProfileJsonEditorModal } from './ProfileJsonEditorModal';
import { RulesCatalogTable } from './RulesCatalogTable';
import { isSystemProfile, matchesProfileFilter } from '../utils/hardeningUI';

interface ProfilesListProps {
  profiles: HardeningProfile[];
  /** Sin filtro se muestran todos los perfiles. */
  filterType?: ProfileListFilter;
  canWrite?: boolean;
  isSuperuser?: boolean;
  onProfilesChanged?: () => void | Promise<void>;
}

const LIST_COPY: Record<ProfileListFilter | 'all', { title: string; subtitle: string; empty: string }> = {
  all: {
    title: 'Perfiles de hardening',
    subtitle: 'Selecciona un perfil para ver sus reglas o administra su JSON.',
    empty: 'No hay perfiles registrados.',
  },
  system: {
    title: 'Perfiles base',
    subtitle: 'Estándares del sistema (CIS, Fortinet Best Practices). Solo el superadministrador puede eliminarlos.',
    empty: 'No hay perfiles base del sistema registrados.',
  },
  campaign: {
    title: 'Campañas de amenazas',
    subtitle: 'Perfiles importados para campañas reactivas, boletines PSIRT o necesidades propias.',
    empty: 'Aún no hay campañas importadas. Importa un perfil JSON para crear la primera.',
  },
};

export const ProfilesList: React.FC<ProfilesListProps> = ({
  profiles,
  filterType,
  canWrite = false,
  isSuperuser = false,
  onProfilesChanged,
}) => {
  const visibleProfiles = useMemo(
    () => (filterType ? profiles.filter((profile) => matchesProfileFilter(profile, filterType)) : profiles),
    [profiles, filterType]
  );
  const copy = LIST_COPY[filterType ?? 'all'];
  const canImport = canWrite && filterType !== 'system';
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileToDelete, setProfileToDelete] = useState<HardeningProfile | null>(null);
  const [ruleEditor, setRuleEditor] = useState<{ ruleId: string | null } | null>(null);
  const [ruleToDelete, setRuleToDelete] = useState<{ id: string; code: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const notifyChanged = async () => {
    await onProfilesChanged?.();
  };

  const openEditor = (profileId: string | null) => {
    setEditingProfileId(profileId);
    setEditorOpen(true);
  };

  const handleExport = async (profile: HardeningProfile) => {
    setFeedback(null);
    try {
      await hardeningService.exportProfileJson(profile.id, profile.code || profile.standard);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
    }
  };

  const handleExportRule = async (ruleId: string) => {
    setFeedback(null);
    try {
      await hardeningService.exportRuleJson(ruleId);
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
    }
  };

  const handleToggleProfile = async (profile: HardeningProfile) => {
    const next = profile.is_enabled === false;
    setBusy(true);
    setFeedback(null);
    try {
      await hardeningService.setProfileEnabled(profile.id, next);
      setFeedback({
        type: 'success',
        message: `Perfil "${profile.name}" y todas sus reglas ${next ? 'habilitados' : 'deshabilitados'}.`,
      });
      await notifyChanged();
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    const ruleCode =
      profiles.flatMap((profile) => profile.rules || []).find((rule) => rule.id === ruleId)?.code ??
      ruleId;
    setBusy(true);
    setFeedback(null);
    try {
      await hardeningService.setRuleEnabled(ruleId, enabled);
      setFeedback({
        type: 'success',
        message: `Regla "${ruleCode}" ${enabled ? 'habilitada' : 'deshabilitada'}.`,
      });
      await notifyChanged();
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRule = async () => {
    if (!ruleToDelete) return;
    setBusy(true);
    setFeedback(null);
    try {
      await hardeningService.deleteRule(ruleToDelete.id);
      setFeedback({ type: 'success', message: `Regla "${ruleToDelete.code}" eliminada.` });
      await notifyChanged();
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
    } finally {
      setRuleToDelete(null);
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (
      !profileToDelete ||
      (isSystemProfile(profileToDelete) && !isSuperuser) ||
      busy
    ) return;
    setBusy(true);
    setFeedback(null);
    try {
      await hardeningService.deleteProfile(profileToDelete.id);
      setSelectedProfileId((current) => current === profileToDelete.id ? '' : current);
      setViewingProfileId((current) => current === profileToDelete.id ? null : current);
      setFeedback({ type: 'success', message: `Perfil "${profileToDelete.name}" eliminado.` });
      setProfileToDelete(null);
      await notifyChanged();
    } catch (err: unknown) {
      setFeedback({ type: 'error', message: parseApiError(err).message });
      setProfileToDelete(null);
    } finally {
      setBusy(false);
    }
  };

  const selectedProfile =
    visibleProfiles.find((p) => p.id === selectedProfileId) || visibleProfiles[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-brand">{copy.title}</h2>
          <p className="text-xs text-secondary">{copy.subtitle}</p>
        </div>
        {canImport && (
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-brand text-white rounded-md text-sm font-medium hover:bg-brand-hover cursor-pointer transition-colors shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <Upload className="w-4 h-4" />
            Importar Perfil
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-3 border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {visibleProfiles.length === 0 && (
        <div className="text-center py-10 border border-dashed border-ui bg-surface">
          <p className="text-sm font-medium text-secondary">{copy.empty}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleProfiles.map((profile) => {
          const isSelected = profile.id === selectedProfile?.id;
          const isSystem = isSystemProfile(profile);
          const isDisabled = profile.is_enabled === false;

          return (
            <div
              key={profile.id}
              data-testid={`profile-card-${profile.id}`}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => setSelectedProfileId(profile.id)}
              className={`flex min-w-0 flex-col border bg-surface p-4 cursor-pointer transition-colors ${
                isSelected ? 'border-brand' : 'border-ui hover:border-slate-400'
              }`}
            >
              <div className="flex justify-between items-start gap-3 mb-2">
                <h3 className="text-sm font-semibold text-brand break-words">{profile.name}</h3>
                <div className="flex flex-col items-end gap-1 text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-secondary">
                    {isSystem ? 'SYSTEM' : profile.profile_type || 'CUSTOM'}
                  </span>
                  {isDisabled && <span className="text-amber-700">Deshabilitado</span>}
                </div>
              </div>

              <p
                className="mb-3 text-xs leading-5 text-secondary line-clamp-3"
                title={profile.description || undefined}
              >
                {profile.description || 'Plantilla predeterminada del estándar.'}
              </p>

              <div
                className="mt-auto flex items-center justify-end"
                onClick={(e) => e.stopPropagation()}
              >
                <ActionsMenu label={`Más acciones de ${profile.name}`}>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => setViewingProfileId(profile.id)}
                    className="text-brand"
                  >
                    <Eye className="w-3 h-3" aria-hidden="true" /> Ver reglas
                  </button>
                  {canWrite && (
                  <>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => void handleExport(profile)}
                      className="text-brand"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" /> Exportar JSON
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => openEditor(profile.id)}
                      className="text-brand"
                    >
                      <FileJson className="w-3 h-3" aria-hidden="true" /> Editar JSON
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleProfile(profile)}
                      className={isDisabled ? 'text-emerald-700' : 'text-amber-700'}
                    >
                      <Power className="w-3 h-3" aria-hidden="true" />
                      {isDisabled ? 'Habilitar' : 'Deshabilitar'}
                    </button>
                    {(!isSystem || isSuperuser) && (
                      <div className="mt-1 border-t border-ui pt-1">
                        <button
                          role="menuitem"
                          type="button"
                          disabled={busy}
                          onClick={() => setProfileToDelete(profile)}
                          className="text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" /> Eliminar
                        </button>
                      </div>
                    )}
                  </>
                  )}
                </ActionsMenu>
              </div>
            </div>
          );
        })}
      </div>

      {selectedProfile && (
        <section
          aria-label={`Reglas del perfil ${selectedProfile.name}`}
          className="bg-surface border border-ui p-4 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="text-lg font-bold text-brand">
                Reglas del Perfil: {selectedProfile.name}
              </h3>
              <p className="text-xs text-secondary">
                Catálogo de verificaciones asignadas a este perfil de cumplimiento.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setRuleEditor({ ruleId: null })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-brand text-white rounded-md hover:bg-brand-hover cursor-pointer shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <Plus className="w-3.5 h-3.5" /> Importar regla (JSON)
                </button>
              )}
              <span className="text-xs font-semibold text-secondary">
                {selectedProfile.rules?.length || 0} reglas asignadas
              </span>
            </div>
          </div>

          <RulesCatalogTable
            rules={selectedProfile.rules || []}
            busy={busy}
            canDeleteRules={!isSystemProfile(selectedProfile)}
            onToggleRuleStatus={canWrite ? handleToggleRule : undefined}
            onViewRuleJson={canWrite ? (rule) => setRuleEditor({ ruleId: rule.id }) : undefined}
            onExportRule={canWrite ? (rule) => handleExportRule(rule.id) : undefined}
            onDeleteRule={
              canWrite
                ? (rule) => setRuleToDelete({ id: rule.id, code: rule.code, name: rule.name })
                : undefined
            }
          />
        </section>
      )}

      <ProfileDetailDrawer
        isOpen={viewingProfileId !== null}
        profileId={viewingProfileId}
        onClose={() => setViewingProfileId(null)}
      />

      <ProfileJsonEditorModal
        isOpen={editorOpen}
        profileId={editingProfileId}
        onClose={() => setEditorOpen(false)}
        onSaved={async () => {
          setFeedback({
            type: 'success',
            message: editingProfileId ? 'Perfil actualizado.' : 'Perfil importado correctamente.',
          });
          await notifyChanged();
        }}
      />

      {selectedProfile && (
        <RuleJsonEditorModal
          isOpen={ruleEditor !== null}
          profileId={selectedProfile.id}
          ruleId={ruleEditor?.ruleId ?? null}
          onClose={() => setRuleEditor(null)}
          onSaved={async () => {
            setFeedback({
              type: 'success',
              message: ruleEditor?.ruleId ? 'Regla actualizada.' : 'Regla importada correctamente.',
            });
            await notifyChanged();
          }}
        />
      )}

      {ruleToDelete && (
        <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-5 space-y-2">
              <h3 className="font-bold text-foreground">Eliminar regla</h3>
              <p className="text-sm text-secondary">
                Se eliminará la regla <strong>{ruleToDelete.code}</strong> ({ruleToDelete.name}) de
                este perfil y dejará de evaluarse en las auditorías. Los reportes y auditorías
                históricas previas se conservarán intactos.
              </p>
            </div>
            <div className="flex justify-end gap-2 p-4 bg-canvas border-t border-ui">
              <button
                type="button"
                onClick={() => setRuleToDelete(null)}
                disabled={busy}
                className="px-4 py-2 border border-ui rounded-md text-sm font-medium text-foreground bg-surface hover:bg-canvas cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteRule()}
                disabled={busy}
                className="px-4 py-2 bg-rose-600 text-white rounded-md text-sm font-medium hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {profileToDelete && (
        <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-profile-title"
            aria-describedby="delete-profile-description"
            className="bg-surface rounded-xl shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="p-5 space-y-2">
              <h3 id="delete-profile-title" className="font-bold text-foreground">Eliminar perfil</h3>
              <p className="text-sm font-medium text-foreground">{profileToDelete.name}</p>
              <p id="delete-profile-description" className="text-sm text-secondary">
                ¿Estás seguro de eliminar este perfil? Esta acción eliminará el perfil del catálogo. Los reportes y auditorías históricas previas se conservarán intactos.
              </p>
            </div>
            <div className="flex justify-end gap-2 p-4 bg-canvas border-t border-ui">
              <button
                type="button"
                autoFocus
                onClick={() => setProfileToDelete(null)}
                disabled={busy}
                className="px-4 py-2 border border-ui rounded-md text-sm font-medium text-foreground bg-surface hover:bg-canvas cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={busy}
                className="px-4 py-2 bg-rose-600 text-white rounded-md text-sm font-medium hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};