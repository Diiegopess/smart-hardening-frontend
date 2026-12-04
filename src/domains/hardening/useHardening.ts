// src/domains/hardening/useHardening.ts

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseApiError } from '../../shared/utils/errorHandler';
import type {
  AuditExecutionPayload,
  AuditReport,
  SystemProfileSnapshot,
  AuditReportExportPayload,
  BackupAuditResponse,
  DeviceAuditPayload,
  ExportFormat,
  Finding,
  FullDeviceAuditPayload,
  FullDeviceAuditReport,
  HardeningProfile,
  RuleCatalogItem,
  PartitionAuditPayload,
} from './hardening.types';
import { hardeningService } from './hardeningService';
import { enrichFindings as enrichFindingList } from './utils/enrichFindings';
import { buildRuleLookup } from './utils/ruleOrdering';

export type LatestSnapshotStatus = 'idle' | 'loading' | 'found' | 'empty' | 'error';

interface LatestSnapshotResult {
  deviceId: string;
  reloadKey: number;
  report: AuditReport | null;
  error: string | null;
}

// Carga el último snapshot guardado del dispositivo sin ejecutar auditorías nuevas.
export const useLatestSnapshot = (deviceId?: string) => {
  const [result, setResult] = useState<LatestSnapshotResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!deviceId) return undefined;
    let isCurrent = true;

    hardeningService
      .getLatestDeviceSnapshot(deviceId)
      .then((report) => {
        if (isCurrent) setResult({ deviceId, reloadKey, report, error: null });
      })
      .catch((err: unknown) => {
        if (isCurrent) {
          setResult({ deviceId, reloadKey, report: null, error: parseApiError(err).message });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [deviceId, reloadKey]);

  // Solo se exponen resultados de la petición vigente para no mezclar dispositivos.
  const current =
    deviceId && result?.deviceId === deviceId && result.reloadKey === reloadKey ? result : null;

  let status: LatestSnapshotStatus = 'idle';
  if (deviceId) {
    if (!current) status = 'loading';
    else if (current.error) status = 'error';
    else status = current.report ? 'found' : 'empty';
  }

  const setSelectedReport = useCallback(
    (report: AuditReport | null) => {
      if (deviceId) setResult({ deviceId, reloadKey, report, error: null });
    },
    [deviceId, reloadKey]
  );

  const refetch = useCallback(() => setReloadKey((key) => key + 1), []);

  return {
    selectedReport: current?.report ?? null,
    setSelectedReport,
    status,
    loading: status === 'loading',
    hasNoSnapshot: status === 'empty',
    error: current?.error ?? null,
    refetch,
  };
};

export const useSystemProfileSnapshots = (deviceId?: string, version = 0) => {
  const [result, setResult] = useState<{
    deviceId: string;
    version: number;
    reloadKey: number;
    profiles: SystemProfileSnapshot[];
    error: string | null;
  } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState<{ deviceId: string; profileId: string } | null>(null);

  useEffect(() => {
    if (!deviceId) return undefined;
    let isCurrent = true;
    hardeningService.getSystemProfileSnapshots(deviceId)
      .then((profiles) => {
        if (isCurrent) setResult({ deviceId, version, reloadKey, profiles, error: null });
      })
      .catch((err: unknown) => {
        if (isCurrent) {
          setResult({ deviceId, version, reloadKey, profiles: [], error: parseApiError(err).message });
        }
      });
    return () => { isCurrent = false; };
  }, [deviceId, version, reloadKey]);

  const current = deviceId && result?.deviceId === deviceId &&
    result.version === version && result.reloadKey === reloadKey ? result : null;
  const profiles = current?.profiles ?? [];
  const selected = profiles.find((profile) =>
    selection !== null && selection.deviceId === deviceId && profile.profile_id === selection.profileId
  ) ?? profiles.find((profile) => profile.snapshot) ?? profiles[0];
  const selectProfile = (profileId: string) => {
    if (deviceId) setSelection({ deviceId, profileId });
  };
  const refetch = useCallback(() => setReloadKey((key) => key + 1), []);
  const status: LatestSnapshotStatus = !deviceId ? 'idle' : !current ? 'loading' :
    current.error ? 'error' : profiles.length ? 'found' : 'empty';
  return {
    profiles,
    selectedProfileId: selected?.profile_id,
    selectedReport: selected?.snapshot ?? null,
    selectProfile,
    status,
    error: current?.error ?? null,
    refetch,
  };
};

// Exportación de reportes persistidos sin cargar perfiles ni catálogo (vistas de solo lectura).
export const useAuditReportExport = () => {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportAuditReport = useCallback(async (reportId: string, format: ExportFormat = 'pdf') => {
    setExporting(true);
    setError(null);
    try {
      const blobData = await hardeningService.exportReport(reportId, format);
      hardeningService.saveReportBlob(blobData, reportId, format);
    } catch (err: unknown) {
      setError(parseApiError(err).message);
    } finally {
      setExporting(false);
    }
  }, []);

  const exportAuditReportPayload = useCallback(
    async (payload: AuditReportExportPayload, format: ExportFormat = 'pdf') => {
      setExporting(true);
      setError(null);
      try {
        const blobData = await hardeningService.exportReportData(payload, format);
        hardeningService.saveReportBlob(blobData, payload.id, format);
      } catch (err: unknown) {
        setError(parseApiError(err).message);
      } finally {
        setExporting(false);
      }
    },
    []
  );

  return { exportAuditReport, exportAuditReportPayload, exporting, error };
};

export interface RegisteredBackupAuditRequest {
  file: File;
  deviceId: string;
  /** Si se indica, solo se audita esa partición; si no, chasis + VDOMs del archivo. */
  partitionId?: string | null;
  profileId?: string | null;
  standard?: string | null;
}

export interface RegisteredBackupAuditResult {
  deviceId: string;
  reportId: string;
  scope: 'DEVICE' | 'PARTITION';
}

export interface UseHardeningOptions {
  loadInitialData?: boolean;
  catalogRules?: RuleCatalogItem[];
}

// Auditoría volátil sobre un dispositivo registrado vía .conf (no genera snapshot ni historial).
export const useRegisteredBackupAudit = () => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<RegisteredBackupAuditResult | null>(null);

  const runAudit = useCallback(
    async ({
      file,
      deviceId,
      partitionId,
      profileId,
      standard,
    }: RegisteredBackupAuditRequest): Promise<RegisteredBackupAuditResult | null> => {
      setRunning(true);
      setError(null);
      try {
        const common = { file, profile_id: profileId || null, standard: standard || null };
        const result: RegisteredBackupAuditResult = partitionId
          ? {
              deviceId,
              scope: 'PARTITION',
              reportId: (
                await hardeningService.runPartitionBackupAudit({ ...common, partition_id: partitionId })
              ).id,
            }
          : {
              deviceId,
              scope: 'DEVICE',
              reportId: (
                await hardeningService.runDeviceBackupAudit({ ...common, device_id: deviceId })
              ).id,
            };
        setLastResult(result);
        return result;
      } catch (err: unknown) {
        setError(parseApiError(err).message || 'No se pudo auditar el archivo de backup.');
        return null;
      } finally {
        setRunning(false);
      }
    },
    []
  );

  const reset = useCallback(() => {
    setError(null);
    setLastResult(null);
  }, []);

  return { runAudit, running, error, lastResult, reset };
};

// Catálogo de reglas (sin perfiles) para resolver nombre/descripción de hallazgos guardados.
export const useRulesCatalog = () => {
  const [rules, setRules] = useState<RuleCatalogItem[]>([]);

  useEffect(() => {
    let isCurrent = true;
    hardeningService
      .getRulesCatalog()
      .then((groups) => {
        if (!isCurrent) return;
        const unique = new Map<string, RuleCatalogItem>();
        (groups || []).flatMap((group) => group.rules || []).forEach((rule) => {
          if (!unique.has(rule.id)) unique.set(rule.id, rule);
        });
        setRules(Array.from(unique.values()));
      })
      .catch(() => {
        // Sin catálogo los hallazgos se muestran con su propia información.
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  return rules;
};

export const useHardening = (
  initialStandard?: string,
  options: UseHardeningOptions = {},
) => {
  const { loadInitialData = true, catalogRules: suppliedCatalogRules } = options;
  const [report, setReport] = useState<AuditReport | null>(null);
  const [fullReport, setFullReport] = useState<FullDeviceAuditReport | null>(null);
  const [backupReport, setBackupReport] = useState<BackupAuditResponse | null>(null);
  const [profiles, setProfiles] = useState<HardeningProfile[]>([]);
  const [loadedCatalogRules, setLoadedCatalogRules] = useState<RuleCatalogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(loadInitialData);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const catalogRules = suppliedCatalogRules ?? loadedCatalogRules;
  const ruleLookup = useMemo(() => buildRuleLookup(catalogRules), [catalogRules]);

  const fetchData = useCallback(async (standard?: string, showLoading = true) => {
    if (showLoading) {
      setLoading(true);
      setError(null);
    }
    try {
      const activeStandard = standard || initialStandard;

      const [profilesData, ruleGroups] = await Promise.all([
        hardeningService.getProfiles(activeStandard),
        hardeningService.getRulesCatalog(activeStandard),
      ]);

      setProfiles(profilesData || []);

      const extractedRules = (ruleGroups || []).flatMap((group) => group.rules || []);
      const rulesMap = new Map<string, RuleCatalogItem>();
      extractedRules.forEach((rule) => {
        const key = rule.id;
        if (!rulesMap.has(key)) {
          rulesMap.set(key, rule);
        }
      });

      setLoadedCatalogRules(Array.from(rulesMap.values()));
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [initialStandard]);

  useEffect(() => {
    // The fetch updates state only after its network requests settle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (loadInitialData) void fetchData(undefined, false);
  }, [fetchData, loadInitialData]);

  const enrichFindings = useCallback(
    (rawFindings: Finding[]): Finding[] => enrichFindingList(rawFindings, ruleLookup),
    [ruleLookup],
  );

  // Auditoría dedicada para Chasis Físico / Global
  const executeDeviceAudit = async (payload: DeviceAuditPayload): Promise<AuditReport> => {
    setLoading(true);
    setError(null);
    try {
      const normalizedPayload: DeviceAuditPayload = {
        ...payload,
        standard: payload.standard || initialStandard,
      };
      const data = await hardeningService.runDeviceAudit(normalizedPayload);
      const normalizedReport: AuditReport = {
        ...data,
        findings: enrichFindings(data.findings || []),
      };
      setReport(normalizedReport);
      setFullReport(null);
      return normalizedReport;
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Auditoría dedicada para una partición lógica.
  const executePartitionAudit = async (payload: PartitionAuditPayload): Promise<AuditReport> => {
    setLoading(true);
    setError(null);
    try {
      const normalizedPayload: PartitionAuditPayload = {
        ...payload,
        standard: payload.standard || initialStandard,
      };
      const data = await hardeningService.runPartitionAudit(normalizedPayload);
      const normalizedReport: AuditReport = {
        ...data,
        findings: enrichFindings(data.findings || []),
      };
      setReport(normalizedReport);
      setFullReport(null);
      return normalizedReport;
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Auditoría integral en vivo: Chasis Global + Particiones activas
  const executeFullDeviceAudit = async (
    payload: FullDeviceAuditPayload
  ): Promise<FullDeviceAuditReport> => {
    setLoading(true);
    setError(null);
    try {
      const normalizedPayload: FullDeviceAuditPayload = {
        ...payload,
        standard: payload.standard || initialStandard,
      };
      const data = await hardeningService.runFullDeviceAudit(normalizedPayload);

      const normalizedFullReport: FullDeviceAuditReport = {
        ...data,
        global_chassis_report: {
          ...data.global_chassis_report,
          findings: enrichFindings(data.global_chassis_report.findings || []),
        },
        partition_reports: (data.partition_reports || []).map((partition) => ({
          ...partition,
          findings: enrichFindings(partition.findings || []),
        })),
      };

      setFullReport(normalizedFullReport);
      setReport(normalizedFullReport.global_chassis_report);
      return normalizedFullReport;
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Enrutamiento polimórfico retrocompatible
  const executeAudit = async (
    payload: AuditExecutionPayload
  ): Promise<AuditReport | FullDeviceAuditReport> => {
    if (payload.target_scope === 'FULL' && payload.device_id) {
      return executeFullDeviceAudit({
        device_id: payload.device_id,
        execution_type: payload.execution_type,
        profile_id: payload.profile_id,
        adhoc_rule_ids: payload.adhoc_rule_ids,
        standard: payload.standard,
        raw_config: payload.raw_config,
      });
    }

    if (payload.partition_id && payload.target_scope !== 'GLOBAL') {
      return executePartitionAudit({
        partition_id: payload.partition_id,
        execution_type: payload.execution_type,
        profile_id: payload.profile_id,
        adhoc_rule_ids: payload.adhoc_rule_ids,
        standard: payload.standard,
        raw_config: payload.raw_config,
      });
    }

    if (payload.device_id) {
      return executeDeviceAudit({
        device_id: payload.device_id,
        execution_type: payload.execution_type,
        profile_id: payload.profile_id,
        adhoc_rule_ids: payload.adhoc_rule_ids,
        standard: payload.standard,
        raw_config: payload.raw_config,
      });
    }

    setLoading(true);
    setError(null);
    try {
      const data = await hardeningService.runAudit(payload);
      const normalizedReport: AuditReport = {
        ...data,
        findings: enrichFindings(data.findings || []),
      };
      setReport(normalizedReport);
      setFullReport(null);
      return normalizedReport;
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const executeBackupAudit = async (
    file: File,
    profileId?: string,
    standard?: string,
    vdom?: string,
    isGlobal: boolean = false,
    adhocRuleIds?: string[]
  ): Promise<BackupAuditResponse> => {
    setLoading(true);
    setError(null);
    try {
      const activeStandard = standard || initialStandard;
      const data = await hardeningService.auditBackupFile(
        file,
        profileId,
        activeStandard,
        vdom,
        isGlobal,
        adhocRuleIds
      );

      const normalizedBackupReport: BackupAuditResponse = {
        ...data,
        findings: enrichFindings(data.findings || []),
        global_report: data.global_report
          ? {
              ...data.global_report,
              findings: enrichFindings(data.global_report.findings || []),
            }
          : null,
        vdom_reports: (data.vdom_reports || []).map((vr) => ({
          ...vr,
          findings: enrichFindings(vr.findings || []),
        })),
      };

      setBackupReport(normalizedBackupReport);
      return normalizedBackupReport;
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const exportAuditReport = async (reportId: string, format: ExportFormat = 'pdf') => {
    setExporting(true);
    setError(null);
    try {
      const blobData = await hardeningService.exportReport(reportId, format);
      hardeningService.saveReportBlob(blobData, reportId, format);
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
    } finally {
      setExporting(false);
    }
  };

  const exportAuditReportData = async (
    payload: AuditReportExportPayload,
    format: ExportFormat = 'pdf'
  ) => {
    setExporting(true);
    setError(null);
    try {
      const blobData = await hardeningService.exportReportData(payload, format);
      hardeningService.saveReportBlob(blobData, payload.id, format);
    } catch (err: unknown) {
      const parsed = parseApiError(err);
      setError(parsed.message);
      throw err;
    } finally {
      setExporting(false);
    }
  };

  return {
    report,
    fullReport,
    backupReport,
    profiles,
    catalogRules,
    loading,
    exporting,
    error,
    executeAudit,
    executeDeviceAudit,
    executePartitionAudit,
    executeFullDeviceAudit,
    executeBackupAudit,
    exportAuditReport,
    exportAuditReportData,
    refetch: (standard?: string) => fetchData(standard),
  };
};