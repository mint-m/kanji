import axios, { AxiosError } from 'axios';
import store from 'store';
import { clearUser } from 'store/modules/user';
import { api } from './apiClient';

// 인증 전 호출이라 apiClient(인터셉터) 대신 직접 axios 사용 — 배포 환경에선 절대 경로 필요
const API_URL = import.meta.env.REACT_APP_API_URL || '';


export interface UserProfile {
  _id: string;
  email: string;
  name: string;
  type: 'google' | 'kakao' | 'local';
  activeProgressType: 'main' | 'sub' | null;
  authProviders?: ('google' | 'kakao' | 'local')[];
}

export interface LoginResult {
  token: string;
  user: UserProfile;
}

// Redux user state shape에 맞게 변환
export const toUserState = (user: UserProfile) => ({
  isLoggedIn: true as const,
  loginStatusType: user.type,
  email: user.email,
  name: user.name,
  activeProgressType: user.activeProgressType ?? null,
});

// localStorage helpers
export const saveTokenLocally = (token: string) => localStorage.setItem('token', token);
export const getTokenLocally = () => localStorage.getItem('token');
export const removeTokenLocally = () => localStorage.removeItem('token');

export const saveUserLocally = (user: UserProfile) => localStorage.setItem('user', JSON.stringify(user));
export const getUserLocally = (): UserProfile | null => {
  const data = localStorage.getItem('user');
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    localStorage.removeItem('user');
    return null;
  }
};
export const removeUserLocally = () => localStorage.removeItem('user');

export const updateLocalUser = (patch: Partial<UserProfile>) => {
  const stored = getUserLocally();
  if (!stored) return;
  saveUserLocally({ ...stored, ...patch });
};

export const getAuthHeaders = (token = getTokenLocally()): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

export class ApiError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

export const handleApiError = (error: unknown): never => {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ message?: string; error?: string; code?: string }>;
    const errorMessage =
      axiosError.response?.data?.message ||
      axiosError.response?.data?.error ||
      axiosError.message ||
      'Unknown API error';
    throw new ApiError(errorMessage, axiosError.response?.data?.code);
  }
  throw error instanceof Error ? error : new Error('Unknown error occurred');
};

const processLoginResponse = (data: { token: string; user: UserProfile }): LoginResult => {
  saveTokenLocally(data.token);
  saveUserLocally(data.user);
  return { token: data.token, user: data.user };
};

export const exchangeCodeForToken = async (
  code: string
): Promise<{ accessToken: string; idToken?: string }> => {
  try {
    const response = await axios.post(`${API_URL}/api/auth/google/access-token`, { code });
    return { accessToken: response.data.accessToken, idToken: response.data.idToken };
  } catch (error) {
    return handleApiError(error);
  }
};

export const loginWithGoogleToken = async (accessToken: string): Promise<LoginResult> => {
  try {
    const response = await axios.post(`${API_URL}/api/auth/google/login`, { accessToken });
    return processLoginResponse(response.data);
  } catch (error) {
    return handleApiError(error);
  }
};

export const loginWithGoogleIdToken = async (credential: string): Promise<LoginResult> => {
  try {
    const response = await axios.post(`${API_URL}/api/auth/google/one-tap`, { credential });
    return processLoginResponse(response.data);
  } catch (error) {
    return handleApiError(error);
  }
};

export const loginWithKakaoCode = async (code: string, redirectUri: string): Promise<LoginResult> => {
  try {
    const response = await axios.post(`${API_URL}/api/auth/kakao/callback`, { code, redirectUri });
    return processLoginResponse(response.data);
  } catch (error) {
    return handleApiError(error);
  }
};


export const logout = (skipRedirect = false): void => {
  removeTokenLocally();
  removeUserLocally();
  store.dispatch(clearUser());
  if (!skipRedirect) {
    window.location.href = '/';
  }
};

export const isAuthenticated = (): boolean => !!getTokenLocally();

export const linkGoogleAccount = async (accessToken: string): Promise<('google' | 'kakao' | 'local')[]> => {
  const response = await api.post<{ authProviders: ('google' | 'kakao' | 'local')[] }>('/api/auth/link/google', { accessToken });
  return response.authProviders;
};

export const linkKakaoAccount = async (code: string, redirectUri: string): Promise<('google' | 'kakao' | 'local')[]> => {
  const response = await api.post<{ authProviders: ('google' | 'kakao' | 'local')[] }>('/api/auth/link/kakao', { code, redirectUri });
  return response.authProviders;
};

const getTokenExpiryMs = (token: string): number | null => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

export const isTokenExpired = (token: string | null): boolean => {
  if (!token) return true;
  const expiryMs = getTokenExpiryMs(token);
  return !expiryMs || expiryMs <= Date.now();
};

// 만료 6시간 전부터 백그라운드로 토큰을 연장해 매일 강제 로그아웃되는 것을 줄인다
const REFRESH_THRESHOLD_MS = 6 * 60 * 60 * 1000;
let refreshInFlight = false;

export const refreshTokenIfNeeded = async (): Promise<void> => {
  const token = getTokenLocally();
  if (!token || refreshInFlight) return;

  const expiryMs = getTokenExpiryMs(token);
  const remaining = expiryMs ? expiryMs - Date.now() : 0;
  if (remaining <= 0 || remaining > REFRESH_THRESHOLD_MS) return;

  refreshInFlight = true;
  try {
    const response = await api.post<{ success: boolean; token: string }>('/api/auth/refresh');
    if (response.token) saveTokenLocally(response.token);
  } catch {
    // 갱신 실패 시 기존 토큰으로 계속 사용 (만료되면 ProtectedRoute가 로그아웃 처리)
  } finally {
    refreshInFlight = false;
  }
};
