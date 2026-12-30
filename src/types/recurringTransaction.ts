import { tr } from '@/i18n'
import type { TransactionType, TransactionCategory, TransactionEntityType } from '@/types/transaction'

export enum RecurringFrequency {
  Monthly = 0,
  Annual = 1,
  Quarterly = 2,
  SemiAnnual = 3
}

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  [RecurringFrequency.Monthly]: tr('Mensal'),
  [RecurringFrequency.Quarterly]: tr('Trimestral'),
  [RecurringFrequency.SemiAnnual]: tr('Semestral'),
  [RecurringFrequency.Annual]: tr('Anual')
}

export const MONTH_LABELS: Record<number, string> = {
  1: tr('Janeiro'), 2: tr('Fevereiro'), 3: tr('Março'), 4: tr('Abril'),
  5: tr('Maio'), 6: tr('Junho'), 7: tr('Julho'), 8: tr('Agosto'),
  9: tr('Setembro'), 10: tr('Outubro'), 11: tr('Novembro'), 12: tr('Dezembro')
}

const MONTH_LABELS_SHORT: Record<number, string> = {
  1: tr('Jan'), 2: tr('Fev'), 3: tr('Mar'), 4: tr('Abr'), 5: tr('Mai'), 6: tr('Jun'),
  7: tr('Jul'), 8: tr('Ago'), 9: tr('Set'), 10: tr('Out'), 11: tr('Nov'), 12: tr('Dez')
}

/** Nº de pagamentos por ano implícito na frequência (12 / 4 / 2 / 1). */
export function recurringOccurrencesPerYear(freq: RecurringFrequency): number {
  switch (freq) {
    case RecurringFrequency.Quarterly: return 4
    case RecurringFrequency.SemiAnnual: return 2
    case RecurringFrequency.Annual: return 1
    default: return 12
  }
}

/** Meses de pagamento (1-12) para uma recorrente não-mensal, dado o mês de referência. */
export function recurringPaymentMonths(freq: RecurringFrequency, referenceMonth: number): number[] {
  const occ = recurringOccurrencesPerYear(freq)
  if (occ >= 12) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  const interval = 12 / occ
  const months: number[] = []
  for (let k = 0; k < occ; k++) {
    months.push(((referenceMonth - 1 + k * interval) % 12) + 1)
  }
  return months.sort((a, b) => a - b)
}

export function shortMonthLabel(month: number): string {
  return MONTH_LABELS_SHORT[month] ?? ''
}

/**
 * Montante que a recorrente contribui para um dado mês de calendário (1-12),
 * assumindo que está ativa nesse mês. Espelha `RecurringTransaction.AmountForMonth` no backend.
 */
export function recurringAmountForMonth(
  r: { frequency: RecurringFrequency; amount: number; annualMonth?: number | null },
  month: number
): number {
  if (r.frequency === RecurringFrequency.Monthly) return r.amount
  const occ = recurringOccurrencesPerYear(r.frequency)
  if (r.annualMonth == null) return Math.round((r.amount * occ / 12) * 100) / 100
  const interval = 12 / occ
  const diff = (((month - r.annualMonth) % interval) + interval) % interval
  return diff === 0 ? r.amount : 0
}

/**
 * Está ativa em (ano, mês 1-12)? O fim é EXCLUSIVO: deixa de contar no próprio mês de fim.
 * ⚠️ Espelho de `RecurringTransaction.IsActiveInMonth` no backend — manter em sincronia.
 */
export function recurringActiveInMonth(
  r: Pick<RecurringTransaction, 'startYear' | 'startMonth' | 'endYear' | 'endMonth'>,
  year: number,
  month: number
): boolean {
  const started = r.startYear < year || (r.startYear === year && r.startMonth <= month)
  const notEnded = r.endYear == null || r.endYear > year || (r.endYear === year && (r.endMonth ?? 13) > month)
  return started && notEnded
}

/** Descrição curta da frequência para listas (ex.: "Trimestral · Mar" ou "Anual"). */
export function recurringFrequencyDescription(
  r: { frequency: RecurringFrequency; annualMonth?: number | null; dayOfMonth?: number | null }
): string {
  const label = RECURRING_FREQUENCY_LABELS[r.frequency]
  const day = r.dayOfMonth != null ? tr(' · dia {0}', [r.dayOfMonth]) : ''
  if (r.frequency === RecurringFrequency.Monthly || r.annualMonth == null) return label + day
  return `${label} · ${shortMonthLabel(r.annualMonth)}${day}`
}

/**
 * Dia efetivo da recorrente num (ano, mês 1-12): o dia escolhido, limitado ao último dia do mês
 * (31 → 30 em abril, 28/29 em fevereiro). Sem dia (recorrentes antigas) → dia 1.
 * ⚠️ Espelho de `RecurringTransaction.DayInMonth` no backend — manter em sincronia.
 */
export function recurringDayInMonth(r: { dayOfMonth?: number | null }, year: number, month: number): number {
  const day = r.dayOfMonth != null && r.dayOfMonth >= 1 && r.dayOfMonth <= 31 ? r.dayOfMonth : 1
  const lastDay = new Date(year, month, 0).getDate()
  return Math.min(day, lastDay)
}

export interface RecurringTransaction {
  id: string
  accountId: string
  householdId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  responsibleUserId?: string | null
  frequency: RecurringFrequency
  annualMonth?: number
  /** Dia do mês (1-31); nos meses mais curtos, o último dia. Null = dia 1 (antigas). */
  dayOfMonth?: number | null
  startMonth: number
  startYear: number
  endMonth?: number
  endYear?: number
  /** Série de versões (o próprio id se nunca foi dividida). Ver "Histórico de valores". */
  seriesId?: string
}

/* ── "Aplicar a alteração a partir de…" (dividir a recorrente num mês) ─────────────────────── */

export interface YearMonth { year: number; month: number }

export function addMonths(ym: YearMonth, n: number): YearMonth {
  const idx = ym.year * 12 + (ym.month - 1) + n
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 }
}

/**
 * Pode dividir-se em (ano, mês)? Só se começou ANTES desse mês e ainda está ativa nele (fim
 * exclusivo). ⚠️ Espelho de `RecurringTransaction.CanSplitAt` no backend.
 */
export function recurringCanSplitAt(
  r: Pick<RecurringTransaction, 'startYear' | 'startMonth' | 'endYear' | 'endMonth'>,
  year: number,
  month: number
): boolean {
  const startedBefore = r.startYear < year || (r.startYear === year && r.startMonth < month)
  const notEnded = r.endYear == null || r.endYear > year || (r.endYear === year && (r.endMonth ?? 13) > month)
  return startedBefore && notEnded
}

/**
 * Mês pré-escolhido para aplicar uma alteração: o mês atual; ou o próximo se o pagamento deste mês
 * já aconteceu (hoje ≥ dia efetivo da recorrente — a mesma regra de "já ocorreu" do backend).
 */
export function recurringDefaultApplyFrom(r: { dayOfMonth?: number | null }, today: Date): YearMonth {
  const current = { year: today.getFullYear(), month: today.getMonth() + 1 }
  const paidThisMonth = today.getDate() >= recurringDayInMonth(r, current.year, current.month)
  return paidThisMonth ? addMonths(current, 1) : current
}

/** Campos financeiros comparáveis (nome/entidade ficam de fora: aplicam-se sempre a tudo). */
export interface RecurringFinancialFields {
  accountId: string
  type: number
  category: number
  amount: number
  destinationAccountId?: string | null
  responsibleUserId?: string | null
  frequency: number
  annualMonth?: number | null
  dayOfMonth?: number | null
}

/** Houve alteração a valores (montante, tipo, categoria, conta, frequência, dia, responsável…)? */
export function recurringHasFinancialChanges(a: RecurringFinancialFields, b: RecurringFinancialFields): boolean {
  const n = (v: string | number | null | undefined) => (v === undefined || v === '' ? null : v)
  return (
    a.accountId !== b.accountId ||
    a.type !== b.type ||
    a.category !== b.category ||
    Number(a.amount) !== Number(b.amount) ||
    n(a.destinationAccountId) !== n(b.destinationAccountId) ||
    n(a.responsibleUserId) !== n(b.responsibleUserId) ||
    a.frequency !== b.frequency ||
    n(a.annualMonth) !== n(b.annualMonth) ||
    (a.dayOfMonth ?? 1) !== (b.dayOfMonth ?? 1)
  )
}

export interface CreateRecurringTransactionRequest {
  accountId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  responsibleUserId?: string | null
  frequency: RecurringFrequency
  annualMonth?: number
  dayOfMonth?: number
}

export interface UpdateRecurringTransactionRequest {
  accountId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  responsibleUserId?: string | null
  frequency: RecurringFrequency
  annualMonth?: number
  dayOfMonth?: number
  /** "Aplicar a partir de": divide a recorrente neste mês. Sem valores = altera todos os meses. */
  applyFromYear?: number
  applyFromMonth?: number
}
