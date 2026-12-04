import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hardeningService } from '../hardeningService';
import type { AuditReport, HardeningProfile, RuleCatalogItem } from '../hardening.types';
import { useHardening, useLatestSnapshot } from '../useHardening';

vi.mock('../hardeningService', () => ({
  hardeningService: {
    getProfiles: vi.fn(),
    getRulesCatalog: vi.fn(),
    runDeviceAudit: vi.fn(),
    runFullDeviceAudit: vi.fn(),
    runPartitionAudit: vi.fn(),
    auditBackupFile: vi.fn(),
    getLatestDeviceSnapshot: vi.fn(),
  },
}));

const mockedService = vi.mocked(hardeningService);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const rule: RuleCatalogItem = {
  id: '6b0b8a52-55a4-4b8e-9f6a-1c2d3e4f5a61',
  code: 'CIS-1',
  profile_id: 'profile-1',
  profile_name: 'CIS baseline',
  name: 'Disable insecure administration',
  description: 'Disable HTTP administration',
  category: 'SYSTEM',
  standard: 'CIS',
  default_severity: 'HIGH',
  scope: 'GLOBAL',
  target_entity: 'system/global',
  is_enabled: true,
  compatibility: {},
};

const profile: HardeningProfile = {
  id: 'profile-1',
  name: 'CIS baseline',
  description: null,
  standard: 'CIS',
  is_default: true,
  code: 'CIS',
  version: '1.0',
  target_platform: 'FortiOS',
  category: 'compliance',
  profile_type: 'SYSTEM',
  rules: [rule],
};

const auditReport: AuditReport = {
  id: 'report-1',
  device_id: 'device-1',
  execution_type: 'ASSIGNED_PROFILE',
  profile_id: profile.id,
  score: 50,
  total_passed: 1,
  total_partial: 0,
  total_failed: 1,
  total_not_applicable: 0,
  executed_at: '2026-10-26T12:00:00Z',
  findings: [
    {
      rule_id: rule.id,
      rule_code: rule.code,
      status: 'PASSED',
      severity: 'HIGH',
      compliance_score: 100,
    },
    {
      // Regla eliminada junto con su perfil: el historial conserva solo el código.
      rule_id: null,
      rule_code: 'CIS-2',
      rule_name: 'Configure idle timeout',
      category: 'SYSTEM',
      expected_value: '300',
      remediation_cmd: 'set admintimeout 5',
      status: 'FAILED',
      severity: 'MEDIUM',
      compliance_score: 0,
    },
  ],
};

const payload = { device_id: 'device-1', profile_id: profile.id };

describe('useHardening', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedService.getProfiles.mockResolvedValue([profile]);
    mockedService.getRulesCatalog.mockResolvedValue([
      { category: 'SYSTEM', count: 1, rules: [rule] },
    ]);
  });

  it('keeps loading active until the initial data request completes', async () => {
    const profilesRequest = deferred<HardeningProfile[]>();
    mockedService.getProfiles.mockReturnValue(profilesRequest.promise);

    const { result } = renderHook(() => useHardening('CIS'));

    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.report).toBeNull();
    expect(result.current.profiles).toEqual([]);
    expect(result.current.catalogRules).toEqual([]);
    expect(mockedService.getProfiles).toHaveBeenCalledWith('CIS');
    expect(mockedService.getRulesCatalog).toHaveBeenCalledWith('CIS');

    await act(async () => {
      profilesRequest.resolve([profile]);
      await profilesRequest.promise;
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.profiles).toEqual([profile]);
    expect(result.current.catalogRules).toEqual([rule]);
    expect(result.current.error).toBeNull();
  });

  it('exposes API errors and stops loading when the initial request fails', async () => {
    mockedService.getRulesCatalog.mockRejectedValue({
      response: { data: { error: { message: 'Catalog unavailable' } } },
    });

    const { result } = renderHook(() => useHardening());

    await waitFor(() => {
      expect(result.current.error).toBe('Catalog unavailable');
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.profiles).toEqual([]);
    expect(result.current.catalogRules).toEqual([]);
    expect(result.current.report).toBeNull();
  });

  it('uses supplied catalog data without fetching profiles or rules again', () => {
    const { result } = renderHook(() =>
      useHardening(undefined, { loadInitialData: false, catalogRules: [rule] }),
    );

    expect(result.current.loading).toBe(false);
    expect(result.current.catalogRules).toEqual([rule]);
    expect(mockedService.getProfiles).not.toHaveBeenCalled();
    expect(mockedService.getRulesCatalog).not.toHaveBeenCalled();
  });

  it('tracks audit loading and stores valid metrics and enriched findings', async () => {
    const auditRequest = deferred<AuditReport>();
    mockedService.runDeviceAudit.mockReturnValue(auditRequest.promise);
    const { result } = renderHook(() => useHardening('CIS'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    let execution!: Promise<AuditReport>;
    act(() => {
      execution = result.current.executeDeviceAudit(payload);
    });

    expect(result.current.loading).toBe(true);
    expect(result.current.report).toBeNull();
    expect(result.current.error).toBeNull();
    expect(mockedService.runDeviceAudit).toHaveBeenCalledWith({
      ...payload,
      standard: 'CIS',
    });

    const expectedReport: AuditReport = {
      ...auditReport,
      findings: [
        {
          ...auditReport.findings[0],
          rule_name: rule.name,
          category: rule.category,
        },
        auditReport.findings[1],
      ],
    };

    await act(async () => {
      auditRequest.resolve(auditReport);
      await expect(execution).resolves.toEqual(expectedReport);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.report).toEqual(expectedReport);
    expect(result.current.fullReport).toBeNull();
    expect(result.current.backupReport).toBeNull();
    expect(result.current.catalogRules).toEqual([rule]);
  });

  it('exposes audit API errors, rejects the operation and resets loading', async () => {
    const apiError = {
      response: { data: { detail: 'Device unavailable' } },
    };
    mockedService.runDeviceAudit.mockRejectedValue(apiError);
    const { result } = renderHook(() => useHardening('CIS'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.executeDeviceAudit(payload)).rejects.toBe(apiError);
    });

    expect(result.current.error).toBe('Device unavailable');
    expect(result.current.loading).toBe(false);
    expect(result.current.report).toBeNull();
    expect(result.current.catalogRules).toEqual([rule]);
  });

  it('clears the previous error when retrying an audit successfully', async () => {
    mockedService.runDeviceAudit.mockRejectedValueOnce(new Error('Audit failed'));
    const { result } = renderHook(() => useHardening('CIS'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.executeDeviceAudit(payload)).rejects.toThrow('Audit failed');
    });
    expect(result.current.error).toBe('Audit failed');

    const auditRequest = deferred<AuditReport>();
    mockedService.runDeviceAudit.mockReturnValueOnce(auditRequest.promise);
    let execution!: Promise<AuditReport>;
    act(() => {
      execution = result.current.executeDeviceAudit(payload);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);

    await act(async () => {
      auditRequest.resolve(auditReport);
      await execution;
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.report?.id).toBe(auditReport.id);
  });
});

describe('useLatestSnapshot', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  const expectNoAuditExecution = () => {
    expect(mockedService.runDeviceAudit).not.toHaveBeenCalled();
    expect(mockedService.runFullDeviceAudit).not.toHaveBeenCalled();
    expect(mockedService.runPartitionAudit).not.toHaveBeenCalled();
    expect(mockedService.auditBackupFile).not.toHaveBeenCalled();
  };

  it('stays idle and skips the request when no device is selected', () => {
    const { result } = renderHook(() => useLatestSnapshot(undefined));

    expect(result.current.status).toBe('idle');
    expect(result.current.selectedReport).toBeNull();
    expect(mockedService.getLatestDeviceSnapshot).not.toHaveBeenCalled();
  });

  it('loads the stored snapshot into selectedReport when a device is selected', async () => {
    mockedService.getLatestDeviceSnapshot.mockResolvedValue(auditReport);
    const { result } = renderHook(() => useLatestSnapshot('device-1'));

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('found'));

    expect(result.current.selectedReport).toEqual(auditReport);
    expect(result.current.hasNoSnapshot).toBe(false);
    expect(mockedService.getLatestDeviceSnapshot).toHaveBeenCalledWith('device-1');
    expectNoAuditExecution();
  });

  it('reports an empty state when the device has no previous audits', async () => {
    mockedService.getLatestDeviceSnapshot.mockResolvedValue(null);
    const { result } = renderHook(() => useLatestSnapshot('device-1'));

    await waitFor(() => expect(result.current.status).toBe('empty'));

    expect(result.current.selectedReport).toBeNull();
    expect(result.current.hasNoSnapshot).toBe(true);
    expect(result.current.error).toBeNull();
    expectNoAuditExecution();
  });

  it('exposes request errors without falling back to a live audit', async () => {
    mockedService.getLatestDeviceSnapshot.mockRejectedValue({
      response: { data: { detail: 'Sin acceso al dispositivo' } },
    });
    const { result } = renderHook(() => useLatestSnapshot('device-1'));

    await waitFor(() => expect(result.current.status).toBe('error'));

    expect(result.current.error).toBe('Sin acceso al dispositivo');
    expect(result.current.selectedReport).toBeNull();
    expectNoAuditExecution();
  });

  it('ignores stale responses after switching to another device', async () => {
    const firstRequest = deferred<AuditReport | null>();
    mockedService.getLatestDeviceSnapshot
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce(null);

    const { result, rerender } = renderHook(
      ({ deviceId }: { deviceId: string }) => useLatestSnapshot(deviceId),
      { initialProps: { deviceId: 'device-1' } }
    );
    rerender({ deviceId: 'device-2' });
    await waitFor(() => expect(result.current.status).toBe('empty'));

    await act(async () => {
      firstRequest.resolve(auditReport);
      await firstRequest.promise;
    });

    expect(result.current.status).toBe('empty');
    expect(result.current.selectedReport).toBeNull();
  });
});
