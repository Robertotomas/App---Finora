<script setup lang="ts">
/** Janela para escolher que datas úteis entram no Calendário. */
import { tr } from '@/i18n'
import BaseModal from '@/components/BaseModal.vue'
import ShellIcon from '@/components/shell/ShellIcon.vue'
import UiButton from '@/components/ui/UiButton.vue'
import type { CalendarKind } from '@/utils/calendarEvents'
import { KIND_LABELS, USEFUL_DATES, type CalendarFilter } from './calendarKinds'

defineProps<{ added: CalendarKind[]; locked: CalendarFilter[] }>()
const emit = defineEmits<{ close: []; toggle: [kind: CalendarKind]; upsell: [] }>()

const groups = [...new Set(USEFUL_DATES.map((u) => u.group))].map((title) => ({ title, items: USEFUL_DATES.filter((u) => u.group === title) }))
</script>

<template>
  <BaseModal :title="tr('Adicionar datas úteis')" :subtitle="tr('Datas que acrescenta ao seu mês. Não alteram nenhum valor.')" @close="emit('close')">
    <section v-for="g in groups" :key="g.title" class="group">
      <h3 class="ui-label">{{ g.title }}</h3>
      <div v-for="u in g.items" :key="u.kind" class="item">
        <span class="icon"><ShellIcon :name="u.icon" :size="18" /></span>
        <div class="text">
          <span class="name">{{ KIND_LABELS[u.kind] }}</span>
          <span class="description">{{ u.description }}</span>
        </div>
        <UiButton v-if="locked.includes(u.kind)" variant="secondary" size="sm" @click="emit('upsell')">
          <template #icon><ShellIcon name="lock" :size="14" /></template>
          {{ tr('Ver planos') }}
        </UiButton>
        <UiButton
          v-else
          variant="secondary"
          size="sm"
          :aria-pressed="added.includes(u.kind)"
          :aria-label="`${KIND_LABELS[u.kind]}: ${added.includes(u.kind) ? tr('Adicionado') : tr('Adicionar')}`"
          @click="emit('toggle', u.kind)"
        >
          <template v-if="added.includes(u.kind)" #icon><ShellIcon name="check" :size="14" /></template>
          {{ added.includes(u.kind) ? tr('Adicionado') : tr('Adicionar') }}
        </UiButton>
      </div>
    </section>
    <template #footer>
      <UiButton @click="emit('close')">{{ tr('Concluído') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.group + .group {
  margin-top: var(--space-5);
}
.group h3 {
  margin: 0;
}
.item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) 0;
}
.item + .item {
  border-top: 1px solid var(--color-border-subtle);
}
.icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
}
.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.name {
  color: var(--color-text-strong);
  font-size: var(--text-base);
  font-weight: var(--weight-medium);
}
.description {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  line-height: 1.45;
}
</style>
