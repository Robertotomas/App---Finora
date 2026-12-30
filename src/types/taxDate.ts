import { tr } from '@/i18n'

export enum TaxCalendar {
  General = 0,
  SelfEmployed = 1
}

/** Data fiscal do Calendário (vem do servidor já traduzida; gere-se no backoffice). */
export interface TaxDate {
  id: string
  calendar: TaxCalendar
  /** Nome curto do imposto ("IRS"): cada um liga-se e desliga-se à parte. */
  tax: string
  /** yyyy-MM-dd */
  date: string
  title: string
  detail: string | null
  sourceUrl: string | null
}

export interface AdminTaxDate {
  id: string
  calendar: TaxCalendar
  tax: string
  date: string
  titlePt: string
  titleEn: string | null
  detailPt: string | null
  detailEn: string | null
  sourceUrl: string | null
}
export type SaveTaxDateRequest = Omit<AdminTaxDate, 'id'>

export const TAX_CALENDAR_LABELS: Record<TaxCalendar, string> = {
  [TaxCalendar.General]: tr('Impostos em Portugal'),
  [TaxCalendar.SelfEmployed]: tr('Trabalho independente')
}

/** A mesma data um ano depois; 28/29 de fevereiro passa para o último dia desse mês. */
export function nextYear(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const last = (year: number) => new Date(year, m, 0).getDate()
  const day = m === 2 && d === last(y) ? last(y + 1) : d
  return `${y + 1}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
