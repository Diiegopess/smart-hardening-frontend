import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../src/core/api/apiClient';
import { hardeningService } from '../../src/domains/hardening/hardeningService';

afterEach(() => vi.restoreAllMocks());

describe('hardeningService.deleteProfile', () => {
  it('envía DELETE al endpoint de perfiles con un UUID string', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const remove = vi.spyOn(apiClient, 'delete').mockResolvedValue({ status: 204 });

    await expect(hardeningService.deleteProfile(id)).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledExactlyOnceWith(`/hardening/profiles/${id}`);
  });

  it('propaga el error de la API', async () => {
    const error = new Error('No se puede eliminar');
    vi.spyOn(apiClient, 'delete').mockRejectedValue(error);

    await expect(hardeningService.deleteProfile('profile-id')).rejects.toBe(error);
  });
});
