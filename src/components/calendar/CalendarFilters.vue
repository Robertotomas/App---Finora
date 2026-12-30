<script setup lang="ts">
/** Painel lateral do Calendário: o que mostrar e com que cor. Os filtros pagos ficam com cadeado no plano Free. */
import { tr } from '@/i18n'
import { computed } from 'vue'
import ShellIcon from '@/components/shell/ShellIcon.vue'
import type { CalendarKind } from '@/utils/calendarEvents'
import CalendarFilterMenu from './CalendarFilterMenu.vue'
import { KIND_LABELS, OWN_FILTERS, kindColor, type CalendarColor, type CalendarFilter } from './calendarKinds'

const props = defineProps<{
  filters: CalendarFilter[]
  hidden: CalendarFilter[]
  locked: CalendarFilter[]
  colorOf: (kind: CalendarKind) => CalendarColor
  taxesOf: (filter: CalendarFilter) => { name: string; shown: boolean }[]
}>()
const emit = defineEmits<{
  toggle: [filter: CalendarFilter]
  only: [filter: CalendarFilter]
  all: []
  color: [kind: CalendarKind, color: CalendarColor]
  remove: [kind: CalendarKind]
  tax: [kind: CalendarKind, name: string]
  add: []
  upsell: []
}>()

const isOwn = (f: CalendarFilter) => OWN_FILTERS.includes(f)
const groups = computed(() => [
  { title: tr('Mostrar'), own: true, items: props.filters.filter(isOwn) },
  { title: tr('Datas úteis'), own: false, items: props.filters.filter((f) => !isOwn(f)) },
])
/** Já só se vê este tipo de evento? (O saldo previsto não conta como evento.) */
function isOnly(f: CalendarFilter): boolean {
  const shown = props.filters.filter((x) => x !== 'balance' && !props.hidden.includes(x) && !props.locked.includes(x))
  return f === 'balance' ? !shown.length : shown.length === 1 && shown[0] === f
}
</script>

<template>
  <aside class="filters" :aria-label="tr('O que mostrar no calendário')">
    <section v-for="group in groups" :key="group.title" class="group">
      <div class="head">
        <h2 class="ui-label title">{{ group.title }}</h2>
        <button v-if="!group.own" type="button" class="add" :aria-label="tr('Adicionar datas úteis')" :title="tr('Adicionar datas úteis')" @click="emit('add')">
          <ShellIcon name="plus" :size="16" />
        </button>
      </div>
      <div v-for="f in group.items" :key="f" class="row">
        <button v-if="locked.includes(f)" type="button" class="filter filter--locked" @click="emit('upsell')">
          <ShellIcon name="lock" :size="16" />
          {{ KIND_LABELS[f] }}
          <span class="sr-only">{{ tr('(planos Pro e Couple)') }}</span>
        </button>
        <template v-else>
          <label class="filter">
            <input type="checkbox" :checked="!hidden.includes(f)" :style="{ accentColor: kindColor(f) }" @change="emit('toggle', f)" />
            {{ KIND_LABELS[f] }}
          </label>
          <CalendarFilterMenu
            :label="KIND_LABELS[f]"
            :color="f === 'balance' ? undefined : colorOf(f)"
            :is-only="isOnly(f)"
            :removable="!group.own"
            :taxes="taxesOf(f)"
            @tax="(name) => f !== 'balance' && emit('tax', f, name)"
            @only="emit('only', f)"
            @all="emit('all')"
            @color="(c) => f !== 'balance' && emit('color', f, c)"
            @remove="f !== 'balance' && emit('remove', f)"
          />
        </template>
      </div>
      <p v-if="!group.items.length" class="none">{{ tr('Nenhuma adicionada.') }}</p>
    </section>
  </aside>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}
.group {
  min-width: 0;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  margin-bottom: var(--space-1);
}
.title {
  margin: 0;
}
.add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}
.add:hover {
  background: var(--color-surface-muted);
  color: var(--color-text-strong);
}
.row {
  display: flex;
  align-items: center;
  margin-left: calc(-1 * var(--space-2));
  border-radius: var(--radius-sm);
}
.row:hover {
  --menu-trigger-opacity: 1;
  background: var(--color-surface-hover);
}
.filter {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  min-height: 34px;
  padding: 0 var(--space-2);
  border: none;
  background: transparent;
  color: var(--color-text);
  font-family: inherit;
  font-size: var(--text-base);
  font-weight: var(--weight-medium);
  text-align: left;
  cursor: pointer;
}
.filter input {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin: 0;
  cursor: pointer;
}
.filter input:focus-visible,
.add:focus-visible,
.filter--locked:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.filter--locked {
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
}
.none {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
