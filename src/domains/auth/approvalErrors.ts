import axios from 'axios';

export const USER_APPROVAL_PENDING_MESSAGE =
  'Tu cuenta está pendiente de aprobación por un administrador. No podrás acceder hasta que sea aprobada.';

export function isUserApprovalPendingError(error: unknown): boolean {
  if (!axios.isAxiosError<{ error?: { code?: string } }>(error)) return false;
  return error.response?.data?.error?.code === 'USER_APPROVAL_PENDING';
}

export const GOOGLE_APPROVAL_PENDING_MESSAGE = USER_APPROVAL_PENDING_MESSAGE;
export const isGoogleApprovalPendingError = isUserApprovalPendingError;
