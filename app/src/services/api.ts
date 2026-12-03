import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { authAdapter } from '@/auth/firebase';
declare module 'axios' {
  interface AxiosRequestConfig {
    _authUid?: string | null;
    _retried?: boolean;
  }
}
const currentUid = () => authAdapter.current()?.uid ?? null;
function ensureSameAccount(uid: string | null | undefined) {
  if (uid !== currentUid()) throw new axios.CanceledError('Account changed. Please retry.');
}
const host = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || (host && host !== 'localhost' ? `http://${host}:8000` : Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000');
export const apiCall = axios.create({ baseURL: API_BASE_URL, timeout: 120000 });
apiCall.interceptors.request.use(async config => {
  const user = authAdapter.current();
  if (config._authUid === undefined) config._authUid = user?.uid ?? null;
  ensureSameAccount(config._authUid);
  if (user) {
    const token = await user.getIdToken();
    ensureSameAccount(config._authUid);
    config.headers.Authorization = `Bearer ${token}`;
  } else config.headers.delete('Authorization');
  return config;
});
apiCall.interceptors.response.use(response => {
  ensureSameAccount(response.config._authUid);
  return response;
}, async error => {
  const config = error.config;
  if (config) ensureSameAccount(config._authUid);
  if (error.response?.status === 401 && config && !config._retried) {
    config._retried = true;
    try {
      const user = authAdapter.current();
      if (!user) throw new Error('Please sign in again.');
      const token = await user.getIdToken(true);
      ensureSameAccount(config._authUid);
      config.headers.Authorization = `Bearer ${token}`;
    } catch (refreshError) {
      ensureSameAccount(config._authUid);
      // Network failures during refresh are retryable, not expired sessions.
      const code = (refreshError as { code?: string })?.code;
      if (['auth/user-disabled', 'auth/user-token-expired', 'auth/invalid-user-token', 'auth/user-not-found'].includes(code || '')) await authAdapter.signOut();
      throw refreshError;
    }
    return apiCall(config);
  }
  if (error.response?.status === 401 && config?._retried) await authAdapter.signOut();
  throw error;
});
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (error.response?.status === 422) return 'Check the fields and try again.';
    if (error.response?.status === 429) return 'Too many requests. Wait a moment and try again.';
    if (error.response && error.response.status >= 500) return 'EatSmart could not complete this request. Please try again shortly.';
    if (error.code === 'ECONNABORTED') return 'This is taking longer than expected. Check your receipts before uploading again.';
    return 'Could not reach EatSmart. Check your connection and try again.';
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
