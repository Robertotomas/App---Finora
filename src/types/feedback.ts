import { LOCALE, tr } from '@/i18n'

export enum FeedbackType {
  Bug = 0,
  Question = 1,
  Suggestion = 2,
  Billing = 3,
  Other = 4,
}

export enum FeedbackStatus {
  New = 0,
  InProgress = 1,
  Closed = 2,
}

export interface FeedbackTicket {
  id: string
  type: FeedbackType
  status: FeedbackStatus
  message: string
  reply: string | null
  createdAt: string
  repliedAt: string | null
}

export interface AdminFeedbackTicket extends FeedbackTicket {
  userName: string
  userEmail: string
  page: string | null
  plan: string | null
  browser: string | null
  language: string
  hasScreenshot: boolean
}

export const FEEDBACK_TYPE_OPTIONS: { value: FeedbackType; label: string }[] = [
  { value: FeedbackType.Bug, label: tr('Problema ou erro') },
  { value: FeedbackType.Question, label: tr('Dúvida') },
  { value: FeedbackType.Suggestion, label: tr('Sugestão') },
  { value: FeedbackType.Billing, label: tr('Subscrição e pagamentos') },
  { value: FeedbackType.Other, label: tr('Outro') },
]

export const feedbackTypeLabel = (type: FeedbackType) =>
  FEEDBACK_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? ''

/** Estado mostrado: fechado com resposta = "Respondido"; sem resposta = "Fechado". */
export function feedbackStatusBadge(t: FeedbackTicket): { label: string; tone: string } {
  if (t.reply) return { label: tr('Respondido'), tone: 'success' }
  if (t.status === FeedbackStatus.Closed) return { label: tr('Fechado'), tone: 'neutral' }
  if (t.status === FeedbackStatus.InProgress) return { label: tr('Em análise'), tone: 'info' }
  return { label: tr('Recebido'), tone: 'warning' }
}

export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })

export const formatDayTime = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
