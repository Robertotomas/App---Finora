<script setup lang="ts">
/** Eventos de um dia (janela do dia em ecrã largo; por baixo da grelha no telemóvel). */
import { LOCALE, tr } from '@/i18n'
import { RouterLink } from 'vue-router'
import ActionMenu from '@/components/ui/ActionMenu.vue'
import type { Reminder } from '@/types/reminder'
import type { CalendarEvent } from '@/utils/calendarEvents'
import { PT_GROUPING } from '@/utils/numberFormat'
import { KIND_LABELS, kindColor } from './calendarKinds'

defineProps<{ events: CalendarEvent[]; balance?: number }>()
const emit = defineEmits<{ edit: [reminder: Reminder]; remove: [reminder: Reminder] }>()

const money = new Intl.NumberFormat(LOCALE, { ...PT_GROUPING, style: 'currency', currency: 'EUR' })
const amountText = (e: CalendarEvent) =>
  (e.kind === 'income' ? '+' : e.kind === 'payment' ? '−' : '') + money.format(e.amount ?? 0)
</script>

<template>
  <div>
    <ul v-if="events.length" class="list">
      <li v-for="e in events" :key="e.id" class="item">
        <span class="dot" :style="{ background: kindColor(e.kind) }" aria-hidden="true" />
        <div class="text">
          <span class="sr-only">{{ KIND_LABELS[e.kind] }}:</span>
          <RouterLink v-if="e.to" :to="e.to" class="title title--link">{{ e.title }}</RouterLink>
          <span v-else class="title">{{ e.title }}</span>
          <span v-if="e.detail" class="detail">{{ e.detail }}</span>
          <span v-if="e.tax" class="detail">
            {{ tr('Informativo. Confirme a data e o valor no Portal das Finanças.') }}
            <a v-if="e.sourceUrl" :href="e.sourceUrl" target="_blank" rel="noopener noreferrer" class="source">{{ tr('Fonte oficial') }}</a>
          </span>
        </div>
        <span v-if="e.amount !== undefined" class="ui-amount" :class="{ 'ui-amount--pos': e.kind === 'income' }">{{ amountText(e) }}</span>
        <ActionMenu
          v-if="e.reminder"
          :aria-label="tr('Ações do lembrete {0}', [e.title])"
          :items="[
            { label: tr('Editar'), onSelect: () => emit('edit', e.reminder!) },
            { label: tr('Eliminar'), danger: true, onSelect: () => emit('remove', e.reminder!) },
          ]"
        />
      </li>
    </ul>
    <p v-else class="empty">{{ tr('Nada marcado para este dia.') }}</p>

    <p v-if="balance !== undefined" class="forecast">
      <span>{{ tr('Saldo previsto no fim do dia') }}</span>
      <span class="ui-amount" :class="{ 'ui-amount--neg': balance < 0 }">{{ money.format(balance) }}</span>
    </p>
  </div>
</template>

<style scoped>
.list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.item {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) 0;
  font-size: var(--text-sm);
}
.item + .item {
  border-top: 1px solid var(--color-border-subtle);
}
.dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  margin-top: 5px;
  border-radius: 3px;
}
.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.title {
  color: var(--color-text-strong);
  font-size: var(--text-base);
  font-weight: var(--weight-medium);
  overflow-wrap: anywhere;
}
.title--link {
  text-decoration: none;
}
.title--link:hover {
  text-decoration: underline;
}
.source {
  color: var(--color-primary-text);
}
.source:focus-visible,
.title--link:focus-visible {
  outline: none;
  border-radius: 4px;
  box-shadow: var(--focus-ring);
}
.detail {
  color: var(--color-text-muted);
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.empty {
  margin: 0;
  padding: var(--space-3) 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
.forecast {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  margin: var(--space-2) 0 0;
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  font-size: var(--text-sm);
}
</style>
