import { afterEach, describe, expect, it, vi } from 'vitest';
import { logSuccessfulLogin } from '../authLogging';

describe('logSuccessfulLogin', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the user ID and username to the browser console', () => {
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => {});

    logSuccessfulLogin({
      id: 'user-123',
      full_name: 'Test User',
    });

    expect(consoleInfo).toHaveBeenCalledWith('[AUTH_LOGIN_SUCCESS]', {
      user_id: 'user-123',
      username: 'Test User',
    });
  });
});
