import { computed, ref } from 'vue'
import { LOCALE, tr } from '@/i18n'
import { adminApi, type AdminHealth, type HealthLevel } from './admin'
import { formatDayTime } from '@/types/feedback'

/** Saúde do sistema, partilhada entre o Dashboard e o sino. null = ainda não se sabe. */
export const health = ref<AdminHealth | null>(null)
export const healthFailed = ref(false)

export async function refreshHealth() {
  try {
    health.value = await adminApi.getHealth()
    healthFailed.value = false
  } catch {
    healthFailed.value = true
  }
}

export interface HealthRow {
  key: 'emails' | 'quotes' | 'reports'
  title: string
  level: HealthLevel
  summary: string
  detail: string
  /** Mensagem técnica do serviço externo (só na falha). */
  error?: string
}

const int = (n: number) => n.toLocaleString(LOCALE)

function emailKind(kind: string) {
  const labels: Record<string, string> = {
    EmailConfirmationLink: tr('Confirmação de email'),
    PasswordResetLink: tr('Recuperação da palavra-passe'),
    CoupleInviteLink: tr('Convite de casal'),
    CoupleInviteOtp: tr('Convite de casal'),
    SubscriptionConfirmation: tr('Confirmação da subscrição'),
    WithdrawalConfirmation: tr('Desistência da subscrição'),
    FeedbackReceived: tr('Aviso de pedido novo'),
    FeedbackReply: tr('Resposta a um pedido'),
    AdminLocked: tr('Alerta de segurança'),
  }
  return labels[kind] ?? kind
}

export function healthRows({ emails, quotes, reports }: AdminHealth): HealthRow[] {
  return [
    {
      key: 'emails',
      title: tr('Emails'),
      level: emails.level,
      summary:
        emails.level === 'error' ? tr('O último email falhou e nenhum saiu depois disso.')
        : emails.level === 'warning' ? tr('Houve falhas nas últimas 24 horas, mas já voltaram a sair.')
        : emails.sent ? tr('Estão a sair normalmente.')
        : tr('Nenhum email enviado nos últimos 7 dias.'),
      detail: [
        tr('7 dias: {0} enviados, {1} falhados', [int(emails.sent), int(emails.failed)]),
        ...(emails.lastFailedAt ? [tr('última falha: {0}, {1}', [emailKind(emails.lastFailedKind ?? ''), formatDayTime(emails.lastFailedAt)])] : []),
      ].join(' · '),
      error: emails.lastError ?? undefined,
    },
    {
      key: 'quotes',
      title: tr('Cotações'),
      level: quotes.level,
      summary:
        quotes.level === 'error' ? tr('A atualização diária falhou.')
        : quotes.level === 'warning' ? tr('A última atualização ficou incompleta.')
        : quotes.total ? tr('Atualizadas nas últimas 24 horas.')
        : tr('Ainda não há investimentos registados.'),
      detail: quotes.total
        ? [
            tr('{0} de {1} símbolos em dia', [int(quotes.updated), int(quotes.total)]),
            ...(quotes.lastUpdateAt ? [tr('última atualização: {0}', [formatDayTime(quotes.lastUpdateAt)])] : []),
          ].join(' · ')
        : '',
    },
    {
      key: 'reports',
      title: tr('Relatórios mensais'),
      level: reports.level,
      summary: reports.missing ? tr('Relatórios em atraso: {0}', [int(reports.missing)]) : tr('Nenhum em atraso.'),
      detail: reports.lastGeneratedAt ? tr('último gerado: {0}', [formatDayTime(reports.lastGeneratedAt)]) : '',
    },
  ]
}

export const healthAlerts = computed(() => (health.value ? healthRows(health.value).filter((r) => r.level !== 'ok') : []))
