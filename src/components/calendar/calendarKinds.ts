import { tr } from '@/i18n'
import type { ShellIconName } from '@/components/shell/ShellIcon.vue'
import type { CalendarKind } from '@/utils/calendarEvents'

/** O que se pode mostrar/esconder: os tipos de evento e o saldo previsto. */
export type CalendarFilter = CalendarKind | 'balance'

export const KIND_LABELS: Record<CalendarFilter, string> = {
  income: tr('Receitas'),
  payment: tr('Pagamentos'),
  goal: tr('Objetivos'),
  investment: tr('Investimentos'),
  reminder: tr('Lembretes'),
  balance: tr('Saldo previsto'),
  tax: tr('Impostos em Portugal'),
  selfemployed: tr('Trabalho independente'),
  earnings: tr('Resultados financeiros'),
}

/** Dados do próprio utilizador: estão sempre na lista. */
export const OWN_FILTERS: CalendarFilter[] = ['income', 'payment', 'goal', 'investment', 'reminder', 'balance']

/** Datas úteis: cada pessoa escolhe quais quer (janela "Adicionar datas úteis"). */
export const USEFUL_DATES: { kind: CalendarKind; group: string; description: string; icon: ShellIconName }[] = [
  {
    kind: 'earnings',
    group: tr('Mercados'),
    description: tr('Os dias em que as empresas em que investe apresentam resultados.'),
    icon: 'trending',
  },
  {
    kind: 'tax',
    group: tr('Impostos'),
    description: tr('IRS, IMI, IUC, e-Fatura e o fim do ano para os PPR.'),
    icon: 'report',
  },
  {
    kind: 'selfemployed',
    group: tr('Impostos'),
    description: tr('Recibos verdes: IVA trimestral e pagamentos por conta do IRS.'),
    icon: 'user',
  },
]

/** Cores que se podem escolher (tokens `--cal-*` em tokens.css, com versão clara e escura). */
export const CALENDAR_COLORS = {
  red: tr('Vermelho'),
  orange: tr('Laranja'),
  amber: tr('Âmbar'),
  lime: tr('Lima'),
  green: tr('Verde'),
  teal: tr('Verde-azulado'),
  cyan: tr('Ciano'),
  blue: tr('Azul'),
  indigo: tr('Índigo'),
  violet: tr('Violeta'),
  pink: tr('Rosa'),
  slate: tr('Cinzento'),
} as const
export type CalendarColor = keyof typeof CALENDAR_COLORS

export const DEFAULT_COLORS: Record<CalendarKind, CalendarColor> = {
  income: 'green',
  payment: 'red',
  goal: 'blue',
  investment: 'violet',
  reminder: 'amber',
  tax: 'cyan',
  selfemployed: 'lime',
  earnings: 'pink',
}

/** Cor de cada tipo: variável definida na raiz da página a partir das escolhas (ver `useCalendarPrefs`). */
export const kindColor = (kind: CalendarFilter) => (kind === 'balance' ? 'var(--color-text-secondary)' : `var(--kind-${kind})`)
