// src/domains/hardening/components/HardeningAuditTab.tsx

import React, { useState } from 'react';
import { ProfilesList } from './ProfilesList';
import { AdHocBuilder } from './AdHocBuilder';
import { AuditHistoryTable } from './AuditHistoryTable';
import { AuditRunner } from './AuditRunner';
import { BackupAuditRunner } from './BackupAuditRunner';
import { useHardening } from '../useHardening';
import { useDevices } from '../../devices/useDevices';
import { isConfigFileDevice } from '../../devices/deviceEndpoint';
import { useAuth } from '../../auth/AuthContext';

type HardeningTabId = 'base' | 'campaigns' | 'adhoc' | 'runner' | 'backup' | 'history';

interface HardeningTabDefinition {
  id: HardeningTabId;
  label: string;
  visible: boolean;
}

export const HardeningAuditTab: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canRead = hasPermission('hardening:read');
  const canExecute = hasPermission('hardening:execute');
  const canManage = hasPermission('hardening:manage');
  const canReadDevices = hasPermission('devices:read');
  const { profiles, catalogRules, refetch, loading, error } = useHardening();
  const enabledProfiles = profiles.filter((profile) => profile.is_enabled !== false);
  const { devices } = useDevices(undefined, canReadDevices);
  const liveDevices = (devices || []).filter((device) => !isConfigFileDevice(device));

  const tabs: HardeningTabDefinition[] = [
    { id: 'base', label: 'Perfiles Base', visible: canRead },
    { id: 'campaigns', label: 'Campañas', visible: canRead },
    { id: 'adhoc', label: 'Evaluación Personalizada (Ad-hoc)', visible: canExecute },
    { id: 'runner', label: 'Auditoría en Vivo', visible: canExecute },
    { id: 'backup', label: 'Auditoría por Archivo (.conf)', visible: canExecute },
    { id: 'history', label: 'Historial de Evaluaciones', visible: canRead },
  ];
  const [activeTab, setActiveTab] = useState<HardeningTabId>('base');

  if (loading) {
    return (
      <div role="status" className="p-4 border border-brand/20 bg-brand/5 text-brand text-sm font-medium">
        Cargando datos de hardening...
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div role="alert" className="mb-4 p-4 border border-red-200 bg-red-50 text-red-700 text-sm font-medium dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <div className="flex items-center justify-between gap-3">
            <span>Error al cargar datos: {error}</span>
            <button type="button" onClick={() => void refetch()} className="underline">
              Reintentar
            </button>
          </div>
        </div>
      )}
      <div className="border-b border-ui">
        <nav className="-mb-px flex flex-wrap gap-x-8" role="tablist">
          {tabs
            .filter((tab) => tab.visible)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-brand text-brand font-medium'
                    : 'border-transparent text-secondary hover:text-foreground hover:border-ui'
                }`}
              >
                {tab.label}
              </button>
            ))}
        </nav>
      </div>

      <div className="py-6">
        {canRead && activeTab === 'base' && (
          <ProfilesList
            key="system"
            filterType="system"
            profiles={profiles}
            canWrite={canManage}
            isSuperuser={Boolean(user?.is_superuser)}
            onProfilesChanged={() => refetch()}
          />
        )}

        {canRead && activeTab === 'campaigns' && (
          <ProfilesList
            key="campaign"
            filterType="campaign"
            profiles={profiles}
            canWrite={canManage}
            isSuperuser={Boolean(user?.is_superuser)}
            onProfilesChanged={() => refetch()}
          />
        )}

        {canExecute && activeTab === 'adhoc' && (
          <AdHocBuilder
            catalogRules={catalogRules}
            devices={devices || []}
          />
        )}

        {canExecute && activeTab === 'runner' && (
          <AuditRunner
            profiles={enabledProfiles}
            devices={liveDevices}
            catalogRules={catalogRules}
          />
        )}

        {canExecute && activeTab === 'backup' && (
          <BackupAuditRunner
            profiles={enabledProfiles}
            catalogRules={catalogRules}
          />
        )}

        {canRead && activeTab === 'history' && (
          <AuditHistoryTable catalogRules={catalogRules} />
        )}
      </div>
    </div>
  );
};
