<script setup lang="ts">
/** Menu "⋯" de um filtro do Calendário: mostrar só este, escolher a cor e retirar (datas úteis). */
import { tr } from '@/i18n'
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { CALENDAR_COLORS, type CalendarColor } from './calendarKinds'

defineProps<{
  label: string
  /** Cor atual; sem ela (saldo previsto) não há cores para escolher. */
  color?: CalendarColor
  isOnly: boolean
  removable: boolean
  /** Impostos deste calendário, para ligar e desligar um a um. */
  taxes: { name: string; shown: boolean }[]
}>()
const emit = defineEmits<{ only: []; all: []; color: [color: CalendarColor]; remove: []; tax: [name: string] }>()

const COLORS = Object.entries(CALENDAR_COLORS) as [CalendarColor, string][]
const WIDTH = 216
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const pos = ref({ top: '0px', left: '0px' })

async function toggle() {
  if (open.value) return close()
  const r = trigger.value!.getBoundingClientRect()
  open.value = true
  await nextTick()
  const panel = root.value!.querySelector<HTMLElement>('.menu')!
  const below = r.bottom + 4 + panel.offsetHeight <= window.innerHeight - 8
  pos.value = {
    top: `${below ? r.bottom + 4 : Math.max(8, r.top - 4 - panel.offsetHeight)}px`,
    left: `${Math.max(8, Math.min(r.right, window.innerWidth - 8) - WIDTH)}px`,
  }
  panel.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  document.addEventListener('click', onOutside, true)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', close)
}
function close() {
  open.value = false
  document.removeEventListener('click', onOutside, true)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', close)
}
/** O menu é fixo: fecha se a página rolar, mas não quando é o próprio menu a rolar. */
function onScroll(e: Event) {
  if (!root.value?.contains(e.target as Node)) close()
}
function onOutside(e: MouseEvent) {
  if (!root.value?.contains(e.target as Node)) close()
}
function onEsc() {
  if (!open.value) return
  close()
  trigger.value?.focus()
}
function onFocusOut(e: FocusEvent) {
  if (e.relatedTarget && !root.value?.contains(e.relatedTarget as Node)) close()
}
function act(run: () => void) {
  close()
  trigger.value?.focus()
  run()
}
onBeforeUnmount(close)
</script>

<template>
  <div ref="root" class="wrap" @keydown.esc.stop="onEsc" @focusout="onFocusOut">
    <button ref="trigger" type="button" class="trigger" :class="{ open }" :aria-label="tr('Opções de {0}', [label])" :aria-expanded="open" @click="toggle">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
    </button>
    <div v-if="open" class="menu" role="group" :aria-label="tr('Opções de {0}', [label])" :style="{ ...pos, width: `${WIDTH}px` }">
      <button v-if="isOnly" type="button" class="shell-menu-item" @click="act(() => emit('all'))">{{ tr('Mostrar todos') }}</button>
      <button v-else type="button" class="shell-menu-item" @click="act(() => emit('only'))">{{ tr('Mostrar só este') }}</button>
      <template v-if="taxes.length > 1">
        <div class="divider" />
        <span class="caption">{{ tr('Impostos') }}</span>
        <label v-for="t in taxes" :key="t.name" class="shell-menu-item tax">
          <input type="checkbox" :checked="t.shown" @change="emit('tax', t.name)" />
          {{ t.name }}
        </label>
      </template>
      <template v-if="color">
        <div class="divider" />
        <span class="caption">{{ tr('Cor') }}</span>
        <div class="swatches">
          <button
            v-for="[id, name] in COLORS"
            :key="id"
            type="button"
            class="swatch"
            :style="{ background: `var(--cal-${id})` }"
            :aria-label="name"
            :title="name"
            :aria-pressed="id === color"
            @click="emit('color', id)"
          >
            <svg v-if="id === color" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
          </button>
        </div>
      </template>
      <template v-if="removable">
        <div class="divider" />
        <button type="button" class="shell-menu-item" @click="act(() => emit('remove'))">{{ tr('Retirar do calendário') }}</button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.wrap {
  display: flex;
  flex-shrink: 0;
}
.trigger {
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
.trigger:hover,
.trigger.open {
  background: var(--color-surface-muted);
  color: var(--color-text-strong);
}
/* Com rato, o "⋯" só aparece ao passar na linha (ou com o teclado); no toque está sempre à vista. */
@media (hover: hover) {
  .trigger:not(.open, :focus-visible) {
    opacity: var(--menu-trigger-opacity, 0);
  }
}
.trigger:focus-visible,
.swatch:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.menu {
  position: fixed;
  z-index: var(--z-popover);
  padding: 4px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
  box-sizing: border-box;
  max-height: calc(100vh - 16px);
  overflow-y: auto;
}
.tax {
  box-sizing: border-box;
}
.tax input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-primary);
}
.tax:focus-within {
  background: var(--color-surface-muted);
}
.divider {
  height: 1px;
  margin: 4px 0;
  background: var(--color-border-subtle);
}
.caption {
  display: block;
  padding: 6px 10px 0;
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}
.swatches {
  display: grid;
  grid-template-columns: repeat(6, 24px);
  justify-content: space-between;
  gap: 8px 0;
  padding: 8px 10px;
}
.swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  color: var(--color-surface);
  cursor: pointer;
}
</style>
