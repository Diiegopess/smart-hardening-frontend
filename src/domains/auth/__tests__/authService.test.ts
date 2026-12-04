import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../../core/api/apiClient';
import { setGooglePendingUserPassword } from '../authService';

vi.mock('../../../core/api/apiClient', () => ({
  default: {
    post: vi.fn(),
  },
}));

describe('setGooglePendingUserPassword', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('sends the verified Google token and new password to the pending setup endpoint', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} });

    await setGooglePendingUserPassword(
      'verified-google-token',
      'Pending-password-123'
    );

    expect(apiClient.post).toHaveBeenCalledWith('/auth/google/set-password', {
      id_token: 'verified-google-token',
      password: 'Pending-password-123',
    });
  });
});
