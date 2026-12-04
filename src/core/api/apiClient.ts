import axios from 'axios';
import { ENV } from '../config';
import {
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from '../tokenHelper';
import type { LoginResponse } from '../../domains/auth/auth.types';

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    _retry?: boolean;
  }
}

export const API_ERROR_EVENTS = {
  unauthorized: 'api:unauthorized',
  forbidden: 'api:forbidden',
  conflict: 'api:conflict',
} as const;

interface ApiErrorEventDetail {
  status: number;
  message: string;
  url?: string;
}

function emitApiErrorEvent(
  eventName: (typeof API_ERROR_EVENTS)[keyof typeof API_ERROR_EVENTS],
  error: unknown,
  status: number
): void {
  if (typeof window === 'undefined') return;

  const axiosError = axios.isAxiosError<{ detail?: unknown; message?: unknown }>(error)
    ? error
    : null;
  const responseMessage =
    axiosError?.response?.data?.detail ?? axiosError?.response?.data?.message;
  const detail: ApiErrorEventDetail = {
    status,
    message:
      typeof responseMessage === 'string'
        ? responseMessage
        : axiosError?.message ?? 'Error en la solicitud a la API.',
    url: axiosError?.config?.url,
  };
  window.dispatchEvent(new CustomEvent<ApiErrorEventDetail>(eventName, { detail }));
}

export const apiClient = axios.create({
  baseURL: ENV.API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshInProgress: Promise<string> | null = null;

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    const endpoint = axios.isAxiosError(error) ? error.config?.url ?? '' : '';
    const isAuthEndpoint = ['/auth/login', '/auth/google', '/auth/refresh', '/auth/logout']
      .some((path) => endpoint.includes(path));

    if (
      status === 401 &&
      !isAuthEndpoint &&
      axios.isAxiosError(error) &&
      error.config &&
      !error.config._retry
    ) {
      error.config._retry = true;
      try {
        if (!refreshInProgress) {
          refreshInProgress = axios
            .post<LoginResponse>(
              `${ENV.API_URL}/auth/refresh`,
              undefined,
              {
                headers: { 'Content-Type': 'application/json' },
                withCredentials: true,
              }
            )
            .then(({ data }) => {
              setAuthToken(data.access_token);
              return data.access_token;
            })
            .finally(() => {
              refreshInProgress = null;
            });
        }
        const accessToken = await refreshInProgress;
        error.config.headers.set('Authorization', `Bearer ${accessToken}`);
        return await apiClient.request(error.config);
      } catch {
        clearAuthToken();
        emitApiErrorEvent(API_ERROR_EVENTS.unauthorized, error, status);
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }

    if (status === 401 && !isAuthEndpoint) {
      clearAuthToken();
      emitApiErrorEvent(API_ERROR_EVENTS.unauthorized, error, status);
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    } else if (status === 403) {
      emitApiErrorEvent(API_ERROR_EVENTS.forbidden, error, status);
    } else if (status === 409) {
      emitApiErrorEvent(API_ERROR_EVENTS.conflict, error, status);
    }

    return Promise.reject(error);
  }
);

export default apiClient;