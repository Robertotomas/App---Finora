<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
/**
 * "Histórico de valores" de uma recorrente: as versões da mesma série (criadas quando se altera
 * "a partir de um mês"), da mais recente para a mais antiga, com o período em que cada uma valeu.
 */
import { computed } from 'vue'
import BaseModal from './BaseModal.vue'
import UiButton from './ui/UiButton.vue'
import {
  type RecurringTransaction,
  addMonths,
  recurringFrequencyDescription,
  shortMonthLabel
} from '@/types/recurringTransaction'

const props = defineProps<{
  open: boolean
  recurring: RecurringTransaction | null
  /** Todas as recorrentes do agregado (incluindo as que já terminaram). */
  all: RecurringTransaction[]
}>()

const emit = defineEmits<{ close: [] }>()

const fmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR' })

const versions = computed(() => {
  const r = props.recurring
  if (!r) return []
  const series = r.seriesId ?? r.id
  return props.all
    .filter((v) => (v.seriesId ?? v.id) === series)
    .sort((a, b) => b.startYear * 12 + b.startMonth - (a.startYear * 12 + a.startMonth))
})

function ym(year: number, month: number) {
  return `${shortMonthLabel(month)} ${year}`
}

/** "desde dez 2026" / "jan 2026 – nov 2026" (o fim guardado é exclusivo → último mês = fim − 1). */
function period(v: RecurringTransaction): string {
  if (v.endYear == null || v.endMonth == null) return tr('Desde {0}', [ym(v.startYear, v.startMonth)])
  const last = addMonths({ year: v.endYear, month: v.endMonth }, -1)
  return `${ym(v.startYear, v.startMonth)} – ${ym(last.year, last.month)}`
}

function isCurrent(v: RecurringTransaction): boolean {
  return v.endYear == null
}
</script>

<template>
  <BaseModal
    v-if="open"
    :title="tr('Histórico de valores')"
    :subtitle="recurring?.description || undefined"
    size="sm"
    @close="emit('close')"
  >
    <ul class="history">
      <li v-for="v in versions" :key="v.id" class="history-row" :class="{ 'is-current': isCurrent(v) }">
        <div class="history-main">
          <span class="history-period">{{ period(v) }}</span>
          <span class="history-meta">{{ recurringFrequencyDescription(v) }}</span>
        </div>
        <span class="history-amount">{{ fmt.format(v.amount) }}</span>
      </li>
    </ul>
    <p class="hint">{{ tr('As alterações feitas "a partir de um mês" mantêm os meses anteriores com os valores antigos.') }}</p>

    <template #footer>
      <UiButton variant="secondary" @click="emit('close')">{{ tr('Fechar') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.history {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.history-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
}
.history-row + .history-row {
  border-top: 1px solid var(--color-border-subtle);
}
.history-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.history-period {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.history-meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.history-amount {
  font-variant-numeric: tabular-nums;
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.history-row:not(.is-current) .history-period,
.history-row:not(.is-current) .history-amount {
  color: var(--color-text-secondary);
  font-weight: var(--weight-medium);
}
.hint {
  margin: var(--space-3) 0 0;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
</style>
