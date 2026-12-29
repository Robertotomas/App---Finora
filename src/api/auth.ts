import api from './client'
import type { Lang } from '@/i18n'
import type { AuthResponse, LoginRequest, RegisterRequest, RegisterResponse, UpdateProfileRequest, User } from '@/types/auth'

export const authApi = {
  register: (data: RegisterRequest) =>
    api.post<RegisterResponse>('/api/auth/register', data),

  login: (data: LoginRequest) =>
    api.post<AuthResponse>('/api/auth/login', data),

  confirmEmail: (token: string) =>
    api.post<{ message: string }>('/api/auth/confirm-email', { token }),

  resendEmailConfirmation: (email: string) =>
    api.post<{ message: string }>('/api/auth/resend-email-confirmation', { email }),

  refresh: (refreshToken: string) =>
    api.post<AuthResponse>('/api/auth/refresh', { refreshToken }),

  // Revoga o refresh token no servidor (terminar sessão).
  logout: (refreshToken: string) =>
    api.post<void>('/api/auth/logout', { refreshToken }),

  forgotPassword: (email: string) =>
    api.post<{ message: string }>('/api/auth/forgot-password', { email }),

  resetPassword: (token: string, newPassword: string) =>
    api.post<{ message: string }>('/api/auth/reset-password', { token, newPassword }),

  // Termina as outras sessões e devolve tokens novos para esta.
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<AuthResponse>('/api/auth/change-password', { currentPassword, newPassword }),

  me: () => api.get('/api/auth/me'),

  getProfile: () => api.get<User>('/api/auth/profile'),

  setLanguage: (language: Lang) => api.put<void>('/api/auth/language', { language }),

  updateProfile: (data: UpdateProfileRequest) => api.put<User>('/api/auth/profile', data),
}
