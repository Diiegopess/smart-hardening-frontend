// src/domains/hardening/hardeningService.ts

import { isAxiosError } from 'axios';
import apiClient from '../../core/api/apiClient';
import { deviceService } from '../devices/deviceService';
import type {
  AuditExecutionPayload,
  AuditReport,
  SystemProfileSnapshot,
  SystemProfileAuditResult,
  AuditReportExportPayload,
  AuditReportListItem,
  BackupAuditResponse,
  DeviceAuditPayload,
  DeviceBackupAuditPayload,
  ExportFormat,
  FetchReportsParams,
  FullDeviceAuditPayload,
  FullDeviceAuditReport,
  HardeningProfile,
  HardeningProfileDetail,
  HardeningProfileImportPayload,
  HardeningRuleDetail,
  HardeningRuleItem,
  RuleGroupResponse,
  PartitionAuditPayload,
  PartitionBackupAuditPayload,
} from './hardening.types';
import { ExecutionType } from './hardening.types';

type BackupAuditFormFields = Pick<
  DeviceBackupAuditPayload,
  'file' | 'profile_id' | 'standard' | 'adhoc_rule_ids'
>;

const buildBackupAuditFormData = ({
  file,
  profile_id,
  standard,
  adhoc_rule_ids,
}: BackupAuditFormFields): FormData => {
  const formData = new FormData();
  formData.append('file', file, file.name);
  if (profile_id) formData.append('profile_id', profile_id);
  if (standard) formData.append('standard', standard);
  if (adhoc_rule_ids?.length) formData.append('adhoc_rule_ids', JSON.stringify(adhoc_rule_ids));
  return formData;
};

export const hardeningService = {
  // Auditoría dedicada para el Chasis Físico / Ámbito Global
  async runDeviceAudit(payload: DeviceAuditPayload): Promise<AuditReport> {
    const { data } = await apiClient.post<AuditReport>('/hardening/audit/device', payload);
    return data;
  },

  // Auditoría dedicada para una partición lógica.
  async runPartitionAudit(payload: PartitionAuditPayload): Promise<AuditReport> {
    const { data } = await apiClient.post<AuditReport>('/hardening/audit/partition', payload);
    return data;
  },

  // Auditoría integral del equipo: Chasis Global + Particiones activas
  async runFullDeviceAudit(payload: FullDeviceAuditPayload): Promise<FullDeviceAuditReport> {
    const { data } = await apiClient.post<FullDeviceAuditReport>(
      '/hardening/audit/device/full',
      payload
    );
    return data;
  },

  async runLiveAudit(
    deviceId: string,
    vdom: string | null | undefined,
    profileId: string
  ): Promise<AuditReport | FullDeviceAuditReport> {
    const normalizedScope = vdom?.trim().toLowerCase();
    if (normalizedScope === '__full_device__' || normalizedScope === 'full') {
      const partitions = await deviceService.getDevicePartitions(deviceId, 'vdom');
      return hardeningService.runFullDeviceAudit({
        device_id: deviceId,
        profile_id: profileId,
        include_partition_ids: partitions.map((partition) => partition.id),
        execution_type: ExecutionType.ASSIGNED_PROFILE,
      });
    }

    if (!normalizedScope || ['global', '__global__', 'root-global'].includes(normalizedScope)) {
      return hardeningService.runDeviceAudit({
        device_id: deviceId,
        profile_id: profileId,
        execution_type: ExecutionType.ASSIGNED_PROFILE,
      });
    }

    const partitions = await deviceService.getDevicePartitions(deviceId, 'vdom');
    const partition = partitions.find(
      (item) => item.id === vdom || item.name.toLowerCase() === normalizedScope
    );
    if (!partition) {
      throw new Error(`No se encontró la VDOM "${vdom}" en el dispositivo seleccionado.`);
    }
    return hardeningService.runPartitionAudit({
      partition_id: partition.id,
      profile_id: profileId,
      execution_type: ExecutionType.ASSIGNED_PROFILE,
    });
  },

  // Método legacy compatible
  async runAudit(payload: AuditExecutionPayload): Promise<AuditReport> {
    const { data } = await apiClient.post<AuditReport>('/hardening/audit', payload);
    return data;
  },

  // Auditoría offline de archivo .conf en memoria
  async auditBackupFile(
    file: File,
    profileId?: string,
    standard?: string,
    vdom?: string,
    isGlobal: boolean = false,
    adhocRuleIds?: string[]
  ): Promise<BackupAuditResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    if (profileId) {
      formData.append('profile_id', profileId);
    }

    if (standard) {
      formData.append('standard', standard);
    }

    if (vdom) {
      formData.append('vdom', vdom);
    }

    formData.append('is_global', String(isGlobal));

    if (adhocRuleIds && adhocRuleIds.length > 0) {
      formData.append('adhoc_rule_ids', JSON.stringify(adhocRuleIds));
    }

    const { data } = await apiClient.post<BackupAuditResponse>(
      '/hardening/audit/backup',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data;
  },

  async runOfflineAudit(
    confFile: File,
    profileId?: string
  ): Promise<BackupAuditResponse> {
    return this.auditBackupFile(confFile, profileId);
  },

  // Auditoría volátil de un dispositivo registrado vía .conf (no genera snapshot ni historial).
  async runDeviceBackupAudit(payload: DeviceBackupAuditPayload): Promise<FullDeviceAuditReport> {
    const formData = buildBackupAuditFormData(payload);
    formData.append('device_id', payload.device_id);
    const { data } = await apiClient.post<FullDeviceAuditReport>(
      '/hardening/audit/backup/device',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data;
  },

  async runPartitionBackupAudit(payload: PartitionBackupAuditPayload): Promise<AuditReport> {
    const formData = buildBackupAuditFormData(payload);
    formData.append('partition_id', payload.partition_id);
    const { data } = await apiClient.post<AuditReport>(
      '/hardening/audit/backup/partition',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return data;
  },

  async getProfiles(standard?: string): Promise<HardeningProfile[]> {
    const { data } = await apiClient.get<HardeningProfile[]>('/hardening/profiles', {
      params: standard ? { standard } : undefined,
    });
    return data;
  },

  async getProfileDetail(profileId: string): Promise<HardeningProfileDetail> {
    const { data } = await apiClient.get<HardeningProfileDetail>(
      `/hardening/profiles/${profileId}/detail`
    );
    return data;
  },

  async importProfile(payload: HardeningProfileImportPayload): Promise<HardeningProfileDetail> {
    const { data } = await apiClient.post<HardeningProfileDetail>(
      '/hardening/profiles/import',
      payload
    );
    return data;
  },

  async updateProfile(
    profileId: string,
    payload: HardeningProfileImportPayload
  ): Promise<HardeningProfileDetail> {
    const { data } = await apiClient.put<HardeningProfileDetail>(
      `/hardening/profiles/${profileId}`,
      payload
    );
    return data;
  },

  async exportProfileJson(profileId: string, profileCode: string): Promise<void> {
    const { data } = await apiClient.get<HardeningProfileImportPayload>(
      `/hardening/profiles/${profileId}/export`
    );
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${profileCode}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 0);
  },

  async setProfileEnabled(profileId: string, isEnabled: boolean): Promise<HardeningProfileDetail> {
    const { data } = await apiClient.patch<HardeningProfileDetail>(`/hardening/profiles/${profileId}/enabled`, {
      is_enabled: isEnabled,
    });
    return data;
  },

  async deleteProfile(profileId: string): Promise<void> {
    await apiClient.delete<void>(`/hardening/profiles/${encodeURIComponent(profileId)}`);
  },

  async getRuleDetail(ruleId: string): Promise<HardeningRuleDetail> {
    const { data } = await apiClient.get<HardeningRuleDetail>(
      `/hardening/rules/${encodeURIComponent(ruleId)}/detail`
    );
    return data;
  },

  async importRule(profileId: string, payload: HardeningRuleItem): Promise<HardeningRuleDetail> {
    const { data } = await apiClient.post<HardeningRuleDetail>(
      `/hardening/profiles/${profileId}/rules/import`,
      payload
    );
    return data;
  },

  async updateRule(ruleId: string, payload: HardeningRuleItem): Promise<HardeningRuleDetail> {
    const { data } = await apiClient.put<HardeningRuleDetail>(
      `/hardening/rules/${encodeURIComponent(ruleId)}`,
      payload
    );
    return data;
  },

  async exportRuleJson(ruleId: string): Promise<void> {
    const { data } = await apiClient.get<HardeningRuleItem>(
      `/hardening/rules/${encodeURIComponent(ruleId)}/export`
    );
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${data.rule_id || ruleId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 0);
  },

  async setRuleEnabled(ruleId: string, isEnabled: boolean): Promise<HardeningRuleDetail> {
    const { data } = await apiClient.patch<HardeningRuleDetail>(`/hardening/rules/${encodeURIComponent(ruleId)}/enabled`, {
      is_enabled: isEnabled,
    });
    return data;
  },

  async deleteRule(ruleId: string): Promise<void> {
    await apiClient.delete(`/hardening/rules/${encodeURIComponent(ruleId)}`);
  },

  async getRulesCatalog(standard?: string): Promise<RuleGroupResponse[]> {
    const { data } = await apiClient.get<RuleGroupResponse[]>('/hardening/rules', {
      params: standard ? { standard } : undefined,
    });
    return data;
  },

  async getAuditReports(params?: FetchReportsParams): Promise<AuditReportListItem[]> {
    const { data } = await apiClient.get<AuditReportListItem[]>('/hardening/reports', {
      params: {
        device_id: params?.device_id,
        partition_id: params?.partition_id,
        limit: params?.limit ?? 50,
        offset: params?.offset ?? 0,
      },
    });
    return data;
  },

  // Solo lectura del último snapshot persistido; nunca dispara una auditoría.
  async getLatestDeviceSnapshot(deviceId: string): Promise<AuditReport | null> {
    try {
      const { data } = await apiClient.get<AuditReport>(
        `/hardening/devices/${encodeURIComponent(deviceId)}/snapshot/latest`
      );
      return data;
    } catch (err: unknown) {
      if (isAxiosError(err) && err.response?.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async getSystemProfileSnapshots(deviceId: string): Promise<SystemProfileSnapshot[]> {
    const { data } = await apiClient.get<SystemProfileSnapshot[]>(
      `/hardening/devices/${encodeURIComponent(deviceId)}/snapshots/system`
    );
    return data;
  },

  async refreshSystemProfileSnapshots(deviceId: string): Promise<SystemProfileAuditResult[]> {
    const { data } = await apiClient.post<SystemProfileAuditResult[]>(
      `/hardening/devices/${encodeURIComponent(deviceId)}/snapshots/system`
    );
    return data;
  },

  async getAuditReportById(reportId: string): Promise<AuditReport> {
    const { data } = await apiClient.get<AuditReport>(`/hardening/reports/${reportId}`);
    return data;
  },

  async exportReport(reportId: string, format: ExportFormat = 'pdf'): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(`/hardening/reports/${reportId}/export`, {
      params: { format },
      responseType: 'blob',
    });
    return data;
  },

  async exportReportData(
    payload: AuditReportExportPayload,
    format: ExportFormat = 'pdf'
  ): Promise<Blob> {
    const { data } = await apiClient.post<Blob>('/hardening/reports/export', payload, {
      params: { format },
      responseType: 'blob',
    });
    return data;
  },

  async downloadReport(reportId: string, format: ExportFormat = 'pdf'): Promise<void> {
    const blob = await this.exportReport(reportId, format);
    this.saveReportBlob(blob, reportId, format);
  },

  saveReportBlob(blob: Blob, reportId: string, format: ExportFormat): void {
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `reporte_hardening_${reportId}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 0);
  },
};