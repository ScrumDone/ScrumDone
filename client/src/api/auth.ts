import { apiGet, apiPost } from './client';

export type LoginRequest = {
  userName: string;
  password: string;
  rememberMe: boolean;
};

export type AuthRole = {
  id: string;
  name: string;
};

export type InviteRequest = {
  userName: string;
  email: string;
  roles: string[];
};

export type RegisterRequest = {
  name: string;
  password: string;
  token: string;
};

export type ForgotPasswordRequest = {
  email: string;
};

export type ResetPasswordRequest = {
  email: string;
  token: string;
  newPassword: string;
};

export function login(body: LoginRequest) {
  return apiPost<void, LoginRequest>('/api/auth/login', body);
}

export function register(invitationId: string, body: RegisterRequest) {
  return apiPost<void, RegisterRequest>(`/api/auth/register/${invitationId}`, body);
}

export function logout() {
  return apiPost<void>('/api/auth/logout');
}

export function forgotPassword(body: ForgotPasswordRequest) {
  return apiPost<void, ForgotPasswordRequest>('/api/auth/forgot-password', body);
}

export function resetPassword(body: ResetPasswordRequest) {
  return apiPost<void, ResetPasswordRequest>('/api/auth/reset-password', body);
}

export function getRoles() {
  return apiGet<AuthRole[]>('/api/auth/roles');
}

export function invite(body: InviteRequest) {
  return apiPost<string, InviteRequest>('/api/auth/invite', body);
}
