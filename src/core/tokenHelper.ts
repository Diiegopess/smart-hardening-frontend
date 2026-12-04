let accessToken: string | null = null;

export function getAuthToken(): string | null {
  return accessToken;
}

export function setAuthToken(token: string): void {
  accessToken = token;
}

export function clearAuthToken(): void {
  accessToken = null;
}
