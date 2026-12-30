<script setup lang="ts">
/** Botão "Adicionar" do Calendário, com a escolha do que registar. */
import { tr } from '@/i18n'
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import ShellIcon, { type ShellIconName } from '@/components/shell/ShellIcon.vue'
import UiButton from '@/components/ui/UiButton.vue'

export type CalendarAddKind = 'transaction' | 'recurring' | 'reminder'
/** No plano Free, "Recorrente" aparece com cadeado (quem usa o menu abre a janela dos planos). */
defineProps<{ recurringLocked: boolean }>()
const emit = defineEmits<{ choose: [kind: CalendarAddKind] }>()

const OPTIONS: { kind: CalendarAddKind; label: string; icon: ShellIconName }[] = [
  { kind: 'transaction', label: tr('Movimento'), icon: 'swap' },
  { kind: 'recurring', label: tr('Recorrente'), icon: 'clock' },
  { kind: 'reminder', label: tr('Lembrete'), icon: 'bell' },
]

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const items = () => [...(root.value?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
const focusTrigger = () => root.value?.querySelector<HTMLElement>('button')?.focus()

async function toggle() {
  open.value = !open.value
  if (!open.value) return
  await nextTick()
  items()[0]?.focus()
}
function choose(kind: CalendarAddKind) {
  open.value = false
  focusTrigger() // o formulário que abre a seguir devolve aqui o foco ao fechar
  emit('choose', kind)
}
function onKeydown(e: KeyboardEvent) {
  if (!open.value) return
  const list = items()
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') list[(i + 1) % list.length]?.focus()
  else if (e.key === 'ArrowUp') list[(i - 1 + list.length) % list.length]?.focus()
  else if (e.key === 'Escape') { open.value = false; focusTrigger() }
  else if (e.key === 'Tab') { open.value = false; return }
  else return
  e.preventDefault()
}
function onOutside(e: MouseEvent) {
  if (!root.value?.contains(e.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('click', onOutside, true))
onBeforeUnmount(() => document.removeEventListener('click', onOutside, true))
</script>

<template>
  <div ref="root" class="add" @keydown="onKeydown">
    <UiButton aria-haspopup="menu" :aria-expanded="open" @click="toggle">
      <template #icon><ShellIcon name="plus" :size="16" /></template>
      {{ tr('Adicionar') }}
    </UiButton>
    <Transition name="dropdown">
      <div v-if="open" class="shell-menu add-menu" role="menu" :aria-label="tr('Adicionar')">
        <button v-for="o in OPTIONS" :key="o.kind" type="button" role="menuitem" class="shell-menu-item" @click="choose(o.kind)">
          <ShellIcon :name="o.icon" :size="16" />
          {{ o.label }}
          <template v-if="o.kind === 'recurring' && recurringLocked">
            <ShellIcon name="lock" :size="14" class="lock" />
            <span class="sr-only">{{ tr('(planos Pro e Couple)') }}</span>
          </template>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.add {
  position: relative;
}
.add-menu {
  z-index: 50;
  min-width: 180px;
}
.lock {
  margin-left: auto;
}
</style>
