import { describe, expect, it } from 'vitest';
import {
  GOOGLE_APPROVAL_PENDING_MESSAGE,
  isGoogleApprovalPendingError,
} from '../approvalErrors';

describe('Disabled account approval handling', () => {
  it('recognizes the backend disabled-account response', () => {
    const error = {
      isAxiosError: true,
      response: { data: { error: { code: 'USER_APPROVAL_PENDING' } } },
    };

    expect(isGoogleApprovalPendingError(error)).toBe(true);
    expect(GOOGLE_APPROVAL_PENDING_MESSAGE).toContain('pendiente de aprobación');
    expect(GOOGLE_APPROVAL_PENDING_MESSAGE).toContain(
      'No podrás acceder hasta que sea aprobada'
    );
  });

  it('does not treat unrelated API errors as pending approval', () => {
    const error = {
      isAxiosError: true,
      response: { data: { error: { code: 'GOOGLE_DOMAIN_NOT_ALLOWED' } } },
    };

    expect(isGoogleApprovalPendingError(error)).toBe(false);
    expect(isGoogleApprovalPendingError(new Error('network failure'))).toBe(false);
  });
});
