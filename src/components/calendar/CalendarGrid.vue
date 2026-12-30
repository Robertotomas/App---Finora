<script setup lang="ts">
/**
 * Grelha do mês (segunda a domingo). Cada dia é um botão: em ecrã largo mostra até 3 eventos e o saldo
 * previsto; no telemóvel só pontos coloridos (o detalhe do dia aparece por baixo, na página).
 */
import { LOCALE, tr } from '@/i18n'
import type { CalendarEvent } from '@/utils/calendarEvents'
import { PT_GROUPING } from '@/utils/numberFormat'
import { kindColor } from './calendarKinds'

const props = defineProps<{
  days: string[]
  month: number
  today: string
  selected: string | null
  events: Map<string, CalendarEvent[]>
  balances: Map<string, number>
}>()
const emit = defineEmits<{ select: [day: string] }>()

const MAX_VISIBLE = 3
const WEEKDAYS = [tr('seg'), tr('ter'), tr('qua'), tr('qui'), tr('sex'), tr('sáb'), tr('dom')]

const money = new Intl.NumberFormat(LOCALE, { ...PT_GROUPING, style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const dayNumber = (day: string) => Number(day.slice(8))
const eventsOf = (day: string) => props.events.get(day) ?? []
/** Com mais de 3, a última linha passa a ser "+N". */
const visible = (day: string) => (eventsOf(day).length > MAX_VISIBLE ? eventsOf(day).slice(0, MAX_VISIBLE - 1) : eventsOf(day))

function label(day: string): string {
  const count = eventsOf(day).length
  const parts = [new Date(`${day}T00:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })]
  if (count) parts.push(count === 1 ? tr('1 evento') : tr('{0} eventos', [count]))
  const balance = props.balances.get(day)
  if (balance !== undefined) parts.push(tr('saldo previsto {0}', [money.format(balance)]))
  return parts.join(', ')
}
</script>

<template>
  <div class="calendar">
    <div class="weekdays" aria-hidden="true">
      <span v-for="d in WEEKDAYS" :key="d" class="weekday">{{ d }}</span>
    </div>
    <div class="days">
      <button
        v-for="day in days"
        :key="day"
        type="button"
        class="day"
        :class="{ 'day--out': Number(day.slice(5, 7)) !== month, 'day--selected': day === selected }"
        :aria-label="label(day)"
        :aria-current="day === today ? 'date' : undefined"
        @click="emit('select', day)"
      >
        <span class="day-number" :class="{ 'day-number--today': day === today }">{{ dayNumber(day) }}</span>
        <span
          v-for="e in visible(day)"
          :key="e.id"
          class="event"
          :style="{ '--event': kindColor(e.kind) }"
        >
          <span class="event-title">{{ e.title }}</span>
        </span>
        <span v-if="eventsOf(day).length > MAX_VISIBLE" class="more">+{{ eventsOf(day).length - visible(day).length }}</span>
        <span
          v-if="balances.has(day)"
          class="balance"
          :class="{ 'balance--neg': balances.get(day)! < 0 }"
        >{{ money.format(balances.get(day)!) }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.calendar {
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
.weekdays,
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.weekday {
  padding: var(--space-2) 10px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
/* As linhas são o fundo a aparecer por entre as células. */
.days {
  gap: 1px;
  border-top: 1px solid var(--color-border);
  background: var(--color-border);
}
.day {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  min-height: 124px;
  padding: 6px;
  border: none;
  background: var(--color-surface);
  color: var(--color-text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--transition-fast);
}
.day:hover {
  background: var(--color-surface-hover);
}
.day:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}
.day-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  min-width: 24px;
  height: 24px;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  font-variant-numeric: tabular-nums;
}
.day--out .day-number {
  color: var(--color-text-subtle);
}
.day--out .event {
  opacity: 0.7;
}
.day-number--today {
  border: 1.5px solid var(--color-text-strong);
  border-radius: var(--radius-full);
  color: var(--color-text-strong);
  font-weight: var(--weight-bold);
}
.event {
  display: block;
  padding: 2px 6px;
  border-left: 3px solid var(--event);
  border-radius: 4px;
  background: color-mix(in srgb, var(--event) 12%, var(--color-surface));
}
.event-title {
  display: block;
  overflow: hidden;
  color: var(--color-text-strong);
  font-size: var(--text-2xs);
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more {
  padding: 0 6px;
  font-size: var(--text-2xs);
  color: var(--color-text-muted);
}
.balance {
  margin-top: auto;
  padding: 0 2px;
  font-size: var(--text-2xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
.balance--neg {
  color: var(--color-danger);
}

@media (max-width: 768px) {
  .weekday {
    padding: var(--space-2) 0;
    text-align: center;
  }
  .day {
    flex-flow: row wrap;
    align-content: flex-start;
    justify-content: center;
    min-height: 56px;
    padding: 4px 2px;
  }
  .day-number {
    flex: 0 0 auto;
    margin: 0 calc(50% - 12px);
  }
  .day--selected {
    background: var(--color-selected);
  }
  .event {
    width: 6px;
    height: 6px;
    padding: 0;
    border: none;
    border-radius: var(--radius-full);
    background: var(--event);
  }
  .event-title,
  .balance {
    display: none;
  }
  .more {
    padding: 0;
    line-height: 6px;
  }
}
</style>
