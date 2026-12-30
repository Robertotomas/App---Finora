import { tr } from '@/i18n'
import type { SavingsObjectiveActive } from '@/types/objective'
import type { EarningsEvent, InvestmentDepositItem, InvestmentDividendItem } from '@/types/investment'
import {
  RecurringFrequency,
  recurringActiveInMonth,
  recurringAmountForMonth,
  recurringDayInMonth,
  recurringFrequencyDescription,
  type RecurringTransaction,
} from '@/types/recurringTransaction'
import { REMINDER_REPEAT_LABELS, ReminderRepeat, reminderOccursOn, type Reminder } from '@/types/reminder'
import { TRANSACTION_CATEGORY_LABELS, TransactionType, type Transaction } from '@/types/transaction'
import { TaxCalendar, type TaxDate } from '@/types/taxDate'

/** Tipos de evento, pela ordem em que aparecem em cada dia. */
export const CALENDAR_KINDS = ['reminder', 'tax', 'selfemployed', 'income', 'payment', 'goal', 'investment', 'earnings'] as const
export type CalendarKind = (typeof CALENDAR_KINDS)[number]

export interface CalendarEvent {
  id: string
  kind: CalendarKind
  date: string
  title: string
  detail?: string
  amount?: number
  /** Página onde se gere (os lembretes gerem-se no próprio calendário). */
  to?: string
  reminder?: Reminder
  /** Imposto: dentro de um calendário de impostos, cada um esconde-se à parte. */
  tax?: string
  /** Página oficial onde a data foi confirmada. */
  sourceUrl?: string
}

export interface CalendarSources {
  transactions: Transaction[]
  recurring: RecurringTransaction[]
  objectives: SavingsObjectiveActive[]
  deposits: InvestmentDepositItem[]
  dividends: InvestmentDividendItem[]
  earnings: EarningsEvent[]
  taxDates: TaxDate[]
  reminders: Reminder[]
}

export const TAX_KIND: Record<TaxCalendar, CalendarKind> = {
  [TaxCalendar.General]: 'tax',
  [TaxCalendar.SelfEmployed]: 'selfemployed',
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Dias (yyyy-MM-dd) das semanas completas, de segunda a domingo, que cobrem o mês (1-12). */
export function monthGrid(year: number, month: number): string[] {
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const cells = Math.ceil((offset + new Date(year, month, 0).getDate()) / 7) * 7
  return Array.from({ length: cells }, (_, i) => toIso(new Date(year, month - 1, 1 - offset + i)))
}

interface Occurrence { recurring: RecurringTransaction; date: string; amount: number }

/** Pagamentos das recorrentes entre dois dias (inclusive), com o montante que conta em cada mês. */
function recurringOccurrences(list: RecurringTransaction[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = []
  let [y, m] = from.split('-').map(Number)
  const [toY, toM] = to.split('-').map(Number)
  while (y < toY || (y === toY && m <= toM)) {
    for (const r of list) {
      const amount = recurringActiveInMonth(r, y, m) ? recurringAmountForMonth(r, m) : 0
      if (amount === 0) continue
      const date = toIso(new Date(y, m - 1, recurringDayInMonth(r, y, m)))
      if (date >= from && date <= to) out.push({ recurring: r, date, amount })
    }
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

const kindOf = (type: TransactionType): CalendarKind => (type === TransactionType.Income ? 'income' : 'payment')
const nameOf = (t: Pick<Transaction, 'description' | 'entityName' | 'category'>) =>
  t.description || t.entityName || TRANSACTION_CATEGORY_LABELS[t.category]

/** Eventos por dia no intervalo. Transferências entre contas próprias não aparecem. */
export function buildEvents(s: CalendarSources, days: string[]): Map<string, CalendarEvent[]> {
  const from = days[0]
  const to = days[days.length - 1]
  const inRange = (d: string) => d >= from && d <= to
  const events: CalendarEvent[] = []

  for (const t of s.transactions) {
    const date = t.date.slice(0, 10)
    if (t.type === TransactionType.Transfer || !inRange(date)) continue
    events.push({
      id: t.id, kind: kindOf(t.type), date, title: nameOf(t), amount: t.amount,
      detail: TRANSACTION_CATEGORY_LABELS[t.category], to: '/transactions?tab=movements',
    })
  }
  for (const { recurring: r, date, amount } of recurringOccurrences(s.recurring, from, to)) {
    if (r.type === TransactionType.Transfer) continue
    const spread = r.frequency !== RecurringFrequency.Monthly && r.annualMonth == null
    events.push({
      id: `${r.id}:${date}`, kind: kindOf(r.type), date, title: nameOf(r), amount,
      detail: spread
        ? tr('{0}, diluída pelos 12 meses', [recurringFrequencyDescription(r)])
        : tr('Recorrente · {0}', [recurringFrequencyDescription(r)]),
      to: '/transactions?tab=recurring',
    })
  }
  for (const o of s.objectives) {
    const date = o.targetDate?.slice(0, 10)
    if (!date || !inRange(date)) continue
    events.push({
      id: o.id, kind: 'goal', date, title: o.name, amount: o.targetAmount,
      detail: tr('Data prevista do objetivo · {0}% concluído', [Math.round(o.progressPercent)]), to: '/goals',
    })
  }
  for (const d of s.deposits) {
    const date = d.date.slice(0, 10)
    // Só os valores em euros têm montante: a API não dá aqui a conversão dos outros.
    if (inRange(date)) events.push({
      id: d.id, kind: 'investment', date, to: '/investments?tab=deposits',
      title: d.amount < 0 ? tr('Levantamento da corretora') : tr('Depósito na corretora'),
      ...(d.currency === 'EUR' ? { amount: Math.abs(d.amount) } : {}),
    })
  }
  for (const d of s.dividends) {
    const date = d.date.slice(0, 10)
    if (inRange(date)) events.push({
      id: d.id, kind: 'investment', date, title: tr('Dividendo de {0}', [d.symbol]), amount: d.netEur, to: '/investments?tab=dividends',
    })
  }
  for (const e of s.earnings) {
    if (inRange(e.date)) events.push({
      id: `${e.holdingId}:${e.date}`, kind: 'earnings', date: e.date, title: tr('Resultados: {0}', [e.name]),
      detail: e.estimated ? tr('Data estimada, ainda por confirmar pela empresa.') : tr('A empresa apresenta resultados neste dia.'),
      to: `/investments/${e.holdingId}`,
    })
  }
  for (const t of s.taxDates) {
    if (inRange(t.date)) events.push({
      id: t.id, kind: TAX_KIND[t.calendar], date: t.date, title: t.title, detail: t.detail ?? undefined,
      tax: t.tax, sourceUrl: t.sourceUrl ?? undefined,
    })
  }
  for (const r of s.reminders) {
    for (const date of days) {
      if (!reminderOccursOn(r, date)) continue
      const repeat = r.repeat === ReminderRepeat.Never ? '' : REMINDER_REPEAT_LABELS[r.repeat]
      events.push({ id: `${r.id}:${date}`, kind: 'reminder', date, title: r.title, detail: r.notes || repeat || undefined, reminder: r })
    }
  }

  const byDay = new Map<string, CalendarEvent[]>()
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])
  for (const list of byDay.values()) list.sort((a, b) => CALENDAR_KINDS.indexOf(a.kind) - CALENDAR_KINDS.indexOf(b.kind))
  return byDay
}

export interface BalanceInput {
  /** Hoje, yyyy-MM-dd. */
  today: string
  /** Último dia a calcular. */
  until: string
  /** Contas não arquivadas, com o saldo que a API devolve. */
  accounts: { id: string; balance: number }[]
  /** Movimentos reais com data depois de hoje (todos, mesmo depois de `until`). */
  futureTransactions: Transaction[]
  recurring: RecurringTransaction[]
}

/**
 * Saldo previsto no fim de cada dia, de hoje até `until`.
 *
 * ⚠️ O saldo da API JÁ inclui os movimentos reais com data futura (a conta é ajustada ao criá-los) e as
 * recorrentes até hoje. Por isso tiram-se primeiro os movimentos futuros e voltam a somar-se cada um no seu dia;
 * das recorrentes só entram as posteriores a hoje.
 */
export function projectBalances(input: BalanceInput): Map<string, number> {
  const ids = new Set(input.accounts.map((a) => a.id))
  const effect = (t: Pick<Transaction, 'type' | 'accountId' | 'destinationAccountId'>, amount: number) => {
    if (t.type === TransactionType.Income) return ids.has(t.accountId) ? amount : 0
    const out = ids.has(t.accountId) ? -amount : 0
    const back = t.type === TransactionType.Transfer && t.destinationAccountId && ids.has(t.destinationAccountId) ? amount : 0
    return out + back
  }

  const changes = new Map<string, number>()
  const add = (date: string, value: number) => changes.set(date, (changes.get(date) ?? 0) + value)

  let balance = input.accounts.reduce((sum, a) => sum + a.balance, 0)
  for (const t of input.futureTransactions) {
    const date = t.date.slice(0, 10)
    if (date <= input.today) continue
    const value = effect(t, t.amount)
    balance -= value
    add(date, value)
  }
  for (const o of recurringOccurrences(input.recurring, input.today, input.until)) {
    if (o.date > input.today) add(o.date, effect(o.recurring, o.amount))
  }

  const result = new Map<string, number>()
  const [y, m, d] = input.today.split('-').map(Number)
  for (let i = 0; ; i++) {
    const day = toIso(new Date(y, m - 1, d + i))
    if (day > input.until) break
    balance += changes.get(day) ?? 0
    result.set(day, Math.round(balance * 100) / 100)
  }
  return result
}
