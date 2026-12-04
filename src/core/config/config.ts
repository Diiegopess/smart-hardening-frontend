const configuredApiUrl =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:8000/api/v1';
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, '');

export const ENV = {
  API_URL: normalizedApiUrl.endsWith('/api/v1')
    ? normalizedApiUrl
    : `${normalizedApiUrl}/api/v1`,
  GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  STORAGE_KEYS: {
    AUTH_TOKEN: 'access_token',
  },
} as const;

export const GOOGLE_CLIENT_ID = ENV.GOOGLE_CLIENT_ID;