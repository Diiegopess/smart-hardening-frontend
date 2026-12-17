import apiClient from '../../core/api/apiClient';
import type { LoginResponse, LoginCredentials, AuthUser } from './auth.types';

let refreshSessionRequest: Promise<LoginResponse> | null = null;

export async function loginWithCredentials(
  credentials: LoginCredentials
): Promise<LoginResponse> {
  const resp = await apiClient.post<LoginResponse>('/auth/login', credentials);
  return resp.data;
}

export async function setAuthenticatedUserPassword(password: string): Promise<void> {
  await apiClient.post('/auth/set-password', { password });
}

export async function setGooglePendingUserPassword(
  idToken: string,
  password: string
): Promise<void> {
  await apiClient.post('/auth/google/set-password', {
    id_token: idToken,
    password,
  });
}

export async function requestPasswordReset(
  email: string,
  recaptchaToken: string
): Promise<void> {
  await apiClient.post('/auth/forgot-password', {
    email,
    recaptcha_token: recaptchaToken,
  });
}

export async function completePasswordReset(
  token: string,
  password: string
): Promise<void> {
  await apiClient.post('/auth/reset-password', { token, password });
}

export async function loginWithGoogle(tokenId: string): Promise<LoginResponse> {
  const resp = await apiClient.post<LoginResponse>('/auth/google', {
    id_token: tokenId,
  });
  return resp.data;
}

export const loginGoogle = loginWithGoogle;

/** Break-glass credentials use the backend's local credential login route. */
export const loginBreakGlass = loginWithCredentials;

export async function fetchCurrentProfile(): Promise<AuthUser> {
  const resp = await apiClient.get<{
    id: string;
    email: string;
    full_name?: string | null;
    has_password: boolean;
    is_superuser?: boolean;
    roles?: Array<{
      name: string;
      permissions?: Array<{ code: string }>;
    }>;
    assigned_client_ids?: string[];
  }>('/users/me');
  const data = resp.data;
  return {
    id: data.id,
    sub: data.id,
    email: data.email,
    full_name: data.full_name || data.email.split('@')[0],
    has_password: data.has_password,
    is_superuser: Boolean(data.is_superuser),
    roles: data.roles?.map((role) => role.name.toUpperCase()) ?? [],
    assigned_client_ids: data.assigned_client_ids ?? [],
    permissions: Array.from(
      new Set(data.roles?.flatMap((role) => role.permissions?.map((permission) => permission.code) ?? []) ?? [])
    ),
  };
}

export async function logoutSession(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export const logout = logoutSession;

export function refreshToken(): Promise<LoginResponse> {
  if (!refreshSessionRequest) {
    refreshSessionRequest = apiClient
      .post<LoginResponse>('/auth/refresh')
      .then((response) => response.data)
      .finally(() => {
        refreshSessionRequest = null;
      });
  }
  return refreshSessionRequest;
}