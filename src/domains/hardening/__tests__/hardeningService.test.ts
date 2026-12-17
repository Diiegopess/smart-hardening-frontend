import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../../core/api/apiClient';
import { hardeningService } from '../hardeningService';
import type { AuditReport } from '../hardening.types';

vi.mock('../../../core/api/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const mockedClient = vi.mocked(apiClient);

const httpError = (status: number) =>
  new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

const snapshot: AuditReport = {
  id: 'report-1',
  device_id: 'device-1',
  execution_type: 'ASSIGNED_PROFILE',
  score: 75,
  total_passed: 3,
  total_partial: 0,
  total_failed: 1,
  total_not_applicable: 0,
  executed_at: '2026-10-26T12:00:00Z',
  findings: [],
};

describe('hardeningService persisted backup audits', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  const file = new File(['config system global\nend'], 'fgt.conf', { type: 'text/plain' });

  it('posts the .conf as multipart to the device backup endpoint', async () => {
    mockedClient.post.mockResolvedValue({ data: { id: 'master-1', device_id: 'device-1' } });

    const result = await hardeningService.runDeviceBackupAudit({
      file,
      device_id: 'device-1',
      profile_id: 'profile-1',
      standard: 'CIS',
    });

    expect(result.id).toBe('master-1');
    const [url, body, config] = mockedClient.post.mock.calls[0];
    expect(url).toBe('/hardening/audit/backup/device');
    const form = body as FormData;
    expect(form.get('device_id')).toBe('device-1');
    expect(form.get('profile_id')).toBe('profile-1');
    expect(form.get('standard')).toBe('CIS');
    expect((form.get('file') as File).name).toBe('fgt.conf');
    expect(form.has('partition_id')).toBe(false);
    expect(config?.headers).toMatchObject({ 'Content-Type': 'multipart/form-data' });
  });

  it('posts the partition scope to the partition backup endpoint', async () => {
    mockedClient.post.mockResolvedValue({ data: { ...snapshot, id: 'partition-report' } });

    const result = await hardeningService.runPartitionBackupAudit({
      file,
      partition_id: 'partition-1',
      adhoc_rule_ids: ['rule-1'],
    });

    expect(result.id).toBe('partition-report');
    const [url, body] = mockedClient.post.mock.calls[0];
    expect(url).toBe('/hardening/audit/backup/partition');
    const form = body as FormData;
    expect(form.get('partition_id')).toBe('partition-1');
    expect(form.get('adhoc_rule_ids')).toBe(JSON.stringify(['rule-1']));
    expect(form.has('profile_id')).toBe(false);
  });
});

describe('hardeningService.getLatestDeviceSnapshot', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('hardeningService.getSystemProfileSnapshots', () => {
    beforeEach(() => vi.resetAllMocks());

    it('loads independent profiles without executing audits', async () => {
      const profiles = [
        { profile_id: 'cis', profile_name: 'JSON CIS', standard: 'CIS', snapshot },
        { profile_id: 'bp', profile_name: 'JSON BP', standard: 'FORTINET_BP', snapshot: null },
      ];
      mockedClient.get.mockResolvedValue({ data: profiles });
      await expect(hardeningService.getSystemProfileSnapshots('device-1')).resolves.toEqual(profiles);
      expect(mockedClient.get).toHaveBeenCalledWith('/hardening/devices/device-1/snapshots/system');
      expect(mockedClient.post).not.toHaveBeenCalled();
    });

    it('requests the live update endpoint and propagates execution errors', async () => {
      const reports = [{ report_id: 'new', profile_id: 'cis', profile_name: 'JSON CIS', score: 92 }];
      mockedClient.post.mockResolvedValue({ data: reports });
      await expect(hardeningService.refreshSystemProfileSnapshots('device-1')).resolves.toEqual(reports);
      expect(mockedClient.post).toHaveBeenCalledWith('/hardening/devices/device-1/snapshots/system');
      const error = httpError(503);
      mockedClient.post.mockRejectedValue(error);
      await expect(hardeningService.refreshSystemProfileSnapshots('device-1')).rejects.toBe(error);
    });

    it.each([403, 404, 500])('does not turn errors into missing metrics (%i)', async (status) => {
      const error = httpError(status);
      mockedClient.get.mockRejectedValue(error);
      await expect(hardeningService.getSystemProfileSnapshots('device-1')).rejects.toBe(error);
    });
  });

  it('requests the read-only snapshot endpoint and returns the report', async () => {
    mockedClient.get.mockResolvedValue({ data: snapshot });

    await expect(hardeningService.getLatestDeviceSnapshot('device-1')).resolves.toEqual(snapshot);

    expect(mockedClient.get).toHaveBeenCalledWith(
      '/hardening/devices/device-1/snapshot/latest'
    );
    expect(mockedClient.post).not.toHaveBeenCalled();
  });

  it('returns null when the device has no stored audits (404)', async () => {
    mockedClient.get.mockRejectedValue(httpError(404));

    await expect(hardeningService.getLatestDeviceSnapshot('device-1')).resolves.toBeNull();
    expect(mockedClient.post).not.toHaveBeenCalled();
  });

  it.each([403, 500])('propagates non-404 errors (%i)', async (status) => {
    const error = httpError(status);
    mockedClient.get.mockRejectedValue(error);

    await expect(hardeningService.getLatestDeviceSnapshot('device-1')).rejects.toBe(error);
  });
});
