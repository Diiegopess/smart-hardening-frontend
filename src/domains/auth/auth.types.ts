export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  requires_password_setup: boolean;
}

export type LoginResponse = TokenResponse;
export type AuthSessionTokens = TokenResponse;

export const GOOGLE_ALLOWED_EMAIL_DOMAIN = 'gammaingenieros.com';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface PasswordResetRequest {
  email: string;
  recaptcha_token: string;
}

export type BreakGlassCredentials = LoginCredentials;

export interface GoogleAuthRequest {
  id_token: string;
}

export type GoogleOAuthLoginPayload = GoogleAuthRequest;

export interface AccessTokenClaims {
  sub: string;
  iat: number;
  exp: number;
  type: 'access';
  jti: string;
  email?: string;
  is_superuser?: boolean;
}

export interface AuthRolePermission {
  code: string;
  description: string;
}

export interface AuthRole {
  id: string;
  name: string;
  description?: string | null;
  permissions: AuthRolePermission[];
}

export interface CurrentUserResponse {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_superuser: boolean;
  roles: AuthRole[];
  assigned_client_ids: string[];
  created_at: string;
  updated_at: string;
}

/** User profile normalized by authService from the backend's /users/me response. */
export interface AuthUser {
  id: string;
  email: string;
  sub: string;
  full_name: string;
  has_password: boolean;
  is_superuser: boolean;
  permissions: string[];
  roles: string[];
  assigned_client_ids: string[];
}
