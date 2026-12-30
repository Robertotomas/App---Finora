import { ref } from 'vue'
import type { AxiosRequestConfig } from 'axios'
import api from './client'
import type { AdminFeedbackTicket, FeedbackStatus, FeedbackType } from '@/types/feedback'
import type { AdminAnnouncement, SaveAnnouncementRequest } from '@/types/announcement'
import type { AdminTaxDate, SaveTaxDateRequest } from '@/types/taxDate'

export interface AdminStats {
  users: { total: number; active: number; unconfirmed: number; newThisMonth: number }
  months: { month: string; newUsers: number; totalUsers: number; activeUsers: number }[]
  plans: { free: number; pro: number; couple: number }
  funnel: AdminFunnel[]
  openFeedback: number
  database: {
    sizeBytes: number
    sizeLimitBytes: number
    filesBytes: number
    filesLimitBytes: number
    connections: number
    maxConnections: number
    tables: { name: string; bytes: number }[]
  }
}

/** Dos registados nos últimos `days` dias (0 = desde sempre), quantos chegaram a cada etapa. */
export interface AdminFunnel {
  days: number
  registered: number
  confirmed: number
  withAccount: number
  withTransaction: number
  paid: number
}

export type HealthLevel = 'ok' | 'warning' | 'error'

export interface AdminHealth {
  emails: {
    level: HealthLevel
    sent: number
    failed: number
    lastSentAt: string | null
    lastFailedAt: string | null
    lastFailedKind: string | null
    lastError: string | null
  }
  quotes: { level: HealthLevel; lastUpdateAt: string | null; updated: number; total: number }
  reports: { level: HealthLevel; missing: number; lastGeneratedAt: string | null }
}

export interface AdminRevenue {
  testMode: boolean
  currency: string
  monthlyRecurringCents: number
  payingCustomers: number
  months: { month: string; grossCents: number; refundedCents: number; feeCents: number }[]
}

/**
 * Sessão de administração: só em memória (nunca em localStorage). Recarregar a página pede o código outra vez.
 * Quem decide o acesso é sempre o servidor; isto só controla o que se mostra.
 */
let sessionToken = ''
export const adminUnlocked = ref(false)
/** O código pode estar desligado no servidor (Admin:RequireCode); nesse caso não há nada para bloquear. */
export const adminCodeRequired = ref(true)

async function call<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const { data } = await api.request<T>({
      ...config,
      url: `/api/admin/${config.url}`,
      headers: { ...config.headers, 'X-Admin-Session': sessionToken },
    })
    return data
  } catch (e) {
    const code = (e as { response?: { data?: { code?: string } } }).response?.data?.code
    if (code === 'ADMIN_CODE_REQUIRED') adminUnlocked.value = false
    throw e
  }
}

export const adminApi = {
  /** 404 = esta conta não é a de administração. */
  async checkSession() {
    const session = await call<{ active: boolean; codeRequired: boolean }>({ url: 'session' })
    adminCodeRequired.value = session.codeRequired
    adminUnlocked.value = session.active
  },
  async openSession(code: string) {
    sessionToken = (await call<{ token: string }>({ url: 'session', method: 'post', data: { code } })).token
    adminUnlocked.value = true
  },
  async closeSession() {
    await call({ url: 'session', method: 'delete' }).catch(() => {})
    sessionToken = ''
    adminUnlocked.value = false
  },

  getStats: () => call<AdminStats>({ url: 'stats' }),
  /** Não prolonga a sessão de administração (o sino pede-a de minuto a minuto). */
  getHealth: () => call<AdminHealth>({ url: 'health' }),
  /** Vazio (204) se o Stripe não estiver configurado. */
  getRevenue: () => call<AdminRevenue | ''>({ url: 'revenue' }),

  /** Pedidos novos, para o sino (não prolonga a sessão de administração). */
  getInbox: () => call<{ count: number; items: AdminFeedbackTicket[] }>({ url: 'inbox' }),
  listFeedback: (params: { status?: FeedbackStatus; type?: FeedbackType; page: number }) =>
    call<{ items: AdminFeedbackTicket[]; total: number; countsByStatus: Record<string, number> }>({ url: 'feedback', params }),
  getFeedback: (id: string) => call<AdminFeedbackTicket>({ url: `feedback/${id}` }),
  getScreenshot: (id: string) => call<Blob>({ url: `feedback/${id}/screenshot`, responseType: 'blob' }),
  setStatus: (id: string, status: FeedbackStatus) =>
    call<void>({ url: `feedback/${id}/status`, method: 'put', data: { status } }),
  reply: (id: string, reply: string) => call<void>({ url: `feedback/${id}/reply`, method: 'post', data: { reply } }),

  listTaxDates: () => call<AdminTaxDate[]>({ url: 'tax-dates' }),
  saveTaxDate: (id: string | null, data: SaveTaxDateRequest) =>
    call<AdminTaxDate>({ url: id ? `tax-dates/${id}` : 'tax-dates', method: id ? 'put' : 'post', data }),
  deleteTaxDate: (id: string) => call<void>({ url: `tax-dates/${id}`, method: 'delete' }),

  listAnnouncements: () => call<AdminAnnouncement[]>({ url: 'announcements' }),
  saveAnnouncement: (id: string | null, data: SaveAnnouncementRequest) =>
    call<AdminAnnouncement>({ url: id ? `announcements/${id}` : 'announcements', method: id ? 'put' : 'post', data }),
  setPublished: (id: string, published: boolean) =>
    call<AdminAnnouncement>({ url: `announcements/${id}/${published ? 'publish' : 'unpublish'}`, method: 'post' }),
  deleteAnnouncement: (id: string) => call<void>({ url: `announcements/${id}`, method: 'delete' }),
  getAnnouncementImage: (id: string) => call<Blob>({ url: `announcements/${id}/image`, responseType: 'blob' }),
  setAnnouncementImage: (id: string, image: Blob | null) => {
    if (!image) return call<AdminAnnouncement>({ url: `announcements/${id}/image`, method: 'delete' })
    const form = new FormData()
    form.append('file', image, 'imagem.jpg')
    return call<AdminAnnouncement>({
      url: `announcements/${id}/image`,
      method: 'put',
      data: form,
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

export function apiErrorMessage(e: unknown, fallback: string): string {
  const err = e as { rateLimitMessage?: string; response?: { data?: { message?: string } } }
  return err.rateLimitMessage || err.response?.data?.message || fallback
}
