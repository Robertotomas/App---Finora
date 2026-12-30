import { tr } from '@/i18n'

export enum ReminderRepeat {
  Never = 0,
  Monthly = 1,
  Annual = 2
}

export const REMINDER_REPEAT_LABELS: Record<ReminderRepeat, string> = {
  [ReminderRepeat.Never]: tr('Não se repete'),
  [ReminderRepeat.Monthly]: tr('Todos os meses'),
  [ReminderRepeat.Annual]: tr('Todos os anos')
}

export interface Reminder {
  id: string
  title: string
  notes: string | null
  /** yyyy-MM-dd; nos que se repetem, a primeira vez. */
  date: string
  repeat: ReminderRepeat
  /** Aviso antecipado, em dias (0 = só no próprio dia). */
  notifyDaysBefore: number
}

/** Avisos possíveis (os mesmos que o servidor aceita). O do próprio dia sai sempre. */
export const REMINDER_NOTICES: { value: number; label: string }[] = [
  { value: 0, label: tr('No próprio dia') },
  { value: 1, label: tr('1 dia antes') },
  { value: 3, label: tr('3 dias antes') },
  { value: 7, label: tr('1 semana antes') }
]
export const DEFAULT_REMINDER_NOTICE = 1

export type SaveReminderRequest = Omit<Reminder, 'id'>

/**
 * O lembrete acontece neste dia (yyyy-MM-dd)? Nos meses sem o dia escolhido, passa para o último.
 * ⚠️ Espelho de `CalendarReminder.OccursOn` no backend — manter em sincronia.
 */
export function reminderOccursOn(r: Pick<Reminder, 'date' | 'repeat'>, day: string): boolean {
  if (day < r.date) return false
  if (r.repeat === ReminderRepeat.Never) return day === r.date
  const [y, m, d] = day.split('-').map(Number)
  const [, startMonth, startDay] = r.date.split('-').map(Number)
  if (r.repeat === ReminderRepeat.Annual && m !== startMonth) return false
  return d === Math.min(startDay, new Date(y, m, 0).getDate())
}
