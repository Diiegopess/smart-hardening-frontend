import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hardeningService } from '../hardeningService';
import { useSystemProfileSnapshots } from '../useHardening';
import type { SystemProfileSnapshot } from '../hardening.types';

vi.mock('../hardeningService', () => ({
  hardeningService: { getSystemProfileSnapshots: vi.fn() },
}));

const service = vi.mocked(hardeningService);
const profiles: SystemProfileSnapshot[] = [
  { profile_id: 'cis', profile_name: 'JSON CIS', standard: 'CIS', snapshot: null },
  { profile_id: 'bp', profile_name: 'JSON BP', standard: 'FORTINET_BP', snapshot: null },
];

describe('useSystemProfileSnapshots', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not fetch without a device and supports independent profile selection', async () => {
    service.getSystemProfileSnapshots.mockResolvedValue(profiles);
    const initialProps: { deviceId?: string } = { deviceId: undefined };
    const { result, rerender } = renderHook(({ deviceId }: { deviceId?: string }) =>
      useSystemProfileSnapshots(deviceId), { initialProps });
    expect(result.current.status).toBe('idle');
    expect(service.getSystemProfileSnapshots).not.toHaveBeenCalled();
    rerender({ deviceId: 'device-1' });
    await waitFor(() => expect(result.current.status).toBe('found'));
    act(() => result.current.selectProfile('bp'));
    expect(result.current.selectedProfileId).toBe('bp');
    expect(result.current.selectedReport).toBeNull();
  });

  it('discards late results after switching devices and clears previous metrics while loading', async () => {
    let finishFirst: (value: SystemProfileSnapshot[]) => void = () => {};
    service.getSystemProfileSnapshots.mockImplementationOnce(() =>
      new Promise((resolve) => { finishFirst = resolve; }));
    service.getSystemProfileSnapshots.mockResolvedValueOnce([profiles[1]]);
    const { result, rerender } = renderHook(({ deviceId }) =>
      useSystemProfileSnapshots(deviceId), { initialProps: { deviceId: 'device-1' } });
    expect(result.current.status).toBe('loading');
    rerender({ deviceId: 'device-2' });
    expect(result.current.profiles).toEqual([]);
    await waitFor(() => expect(result.current.selectedProfileId).toBe('bp'));
    await act(async () => finishFirst([profiles[0]]));
    expect(result.current.profiles).toEqual([profiles[1]]);
    expect(result.current.selectedProfileId).toBe('bp');
  });

  it('reloads every profile on version changes and preserves a valid selection', async () => {
    service.getSystemProfileSnapshots.mockResolvedValue(profiles);
    const { result, rerender } = renderHook(({ version }) =>
      useSystemProfileSnapshots('device-1', version), { initialProps: { version: 0 } });
    await waitFor(() => expect(result.current.status).toBe('found'));
    act(() => result.current.selectProfile('bp'));
    rerender({ version: 1 });
    expect(result.current.status).toBe('loading');
    expect(result.current.profiles).toEqual([]);
    await waitFor(() => expect(service.getSystemProfileSnapshots).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.selectedProfileId).toBe('bp'));
  });
});
