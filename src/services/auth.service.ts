import { EXTENDED_API_TIMEOUT_MS, apiPost } from '@/lib/api-client';
import { clearAccessToken, setAccessToken } from '@/lib/auth-token';
import type { AuthProvider, Gender } from '@/types/enums';

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
  birthDate?: string;
  gender?: Gender;
  emailVerificationToken?: string;
}

export interface SignupEmailVerificationRequestPayload {
  email: string;
}

export interface SignupEmailVerificationRequestResponse {
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export interface SignupEmailVerificationConfirmPayload {
  email: string;
  code: string;
}

export interface SignupEmailVerificationConfirmResponse {
  email: string;
  verificationToken: string;
  expiresInSeconds: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface OAuth2LoginRequest {
  authorizationCode: string;
  redirectUri: string;
}

export interface AuthTokenResponse {
  userId: number;
  email: string;
  name: string;
  defaultProfileId: number;
  accessToken: string;
  accessTokenExpiresIn: number;
  authProvider?: AuthProvider;
  isNewUser?: boolean;
}

export interface RefreshResponse {
  accessToken: string;
  accessTokenExpiresIn: number;
}

export function requestSignupEmailVerification(
  email: string,
): Promise<SignupEmailVerificationRequestResponse> {
  return apiPost<SignupEmailVerificationRequestResponse, SignupEmailVerificationRequestPayload>(
    '/v1/auth/signup/email-verification/request',
    {
      email: email.trim(),
    },
    { timeout: EXTENDED_API_TIMEOUT_MS },
  );
}

export function confirmSignupEmailVerification(
  payload: SignupEmailVerificationConfirmPayload,
): Promise<SignupEmailVerificationConfirmResponse> {
  return apiPost<SignupEmailVerificationConfirmResponse, SignupEmailVerificationConfirmPayload>(
    '/v1/auth/signup/email-verification/confirm',
    {
      email: payload.email.trim(),
      code: payload.code.trim(),
    },
  );
}

export async function signup(payload: SignupRequest): Promise<AuthTokenResponse> {
  const data = await apiPost<AuthTokenResponse, SignupRequest>('/v1/auth/signup', payload);
  setAccessToken(data.accessToken);
  return data;
}

export async function login(payload: LoginRequest): Promise<AuthTokenResponse> {
  const data = await apiPost<AuthTokenResponse, LoginRequest>('/v1/auth/login', payload);
  setAccessToken(data.accessToken);
  return data;
}

export async function oauth2Login(
  provider: 'kakao' | 'google',
  payload: OAuth2LoginRequest,
): Promise<AuthTokenResponse> {
  const data = await apiPost<AuthTokenResponse, OAuth2LoginRequest>(
    `/v1/auth/oauth2/${provider}`,
    payload,
  );
  setAccessToken(data.accessToken);
  return data;
}

export async function refreshSession(): Promise<RefreshResponse> {
  const data = await apiPost<RefreshResponse>('/v1/auth/refresh');
  setAccessToken(data.accessToken);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await apiPost<null>('/v1/auth/logout');
  } finally {
    clearAccessToken();
  }
}

export interface PasswordResetRequestPayload {
  email: string;
}

export interface PasswordResetConfirmPayload {
  token: string;
  newPassword: string;
}

export function requestPasswordReset(email: string): Promise<null> {
  return apiPost<null, PasswordResetRequestPayload>('/v1/auth/password-reset/request', {
    email: email.trim(),
  });
}

export function confirmPasswordReset(payload: PasswordResetConfirmPayload): Promise<null> {
  return apiPost<null, PasswordResetConfirmPayload>('/v1/auth/password-reset/confirm', {
    token: payload.token.trim(),
    newPassword: payload.newPassword,
  });
}
