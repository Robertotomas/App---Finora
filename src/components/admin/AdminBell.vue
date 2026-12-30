<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ShellIcon from '@/components/shell/ShellIcon.vue'
import { adminUnlocked } from '@/api/admin'
import { healthAlerts, refreshHealth } from '@/api/adminHealth'
import { inboxCount, inboxItems, refreshInbox } from '@/api/adminInbox'
import { feedbackTypeLabel, formatDayTime } from '@/types/feedback'

/** Sino do backoffice: alertas do sistema (enquanto durarem) e pedidos novos, até serem respondidos, postos em análise ou fechados. */
const POLL_MS = 60_000
const router = useRouter()
const open = ref(false)
const total = computed(() => inboxCount.value + healthAlerts.value.length)
let timer: ReturnType<typeof setInterval> | undefined

function refresh() {
  if (!adminUnlocked.value || document.hidden) return
  refreshInbox()
  refreshHealth()
}
function toggle() {
  open.value = !open.value
  if (open.value) refresh()
}
function openHealth() {
  open.value = false
  router.push({ name: 'admin-dashboard' })
}
function openTicket(id: string) {
  open.value = false
  router.push({ name: 'admin-feedback', query: { ticket: id } })
}
function onOutside(e: MouseEvent) {
  if (open.value && !(e.target as Element).closest('.admin-bell')) open.value = false
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}

watch(adminUnlocked, refresh)
onMounted(() => {
  refresh()
  timer = setInterval(refresh, POLL_MS)
  document.addEventListener('visibilitychange', refresh) // ao voltar ao separador, atualiza logo
  document.addEventListener('click', onOutside, true)
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', refresh)
  document.removeEventListener('click', onOutside, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="admin-bell">
    <button
      type="button"
      class="shell-icon-btn"
      :class="{ 'is-open': open }"
      :aria-label="total > 0 ? tr('Alertas e pedidos ({0})', [total]) : tr('Alertas e pedidos')"
      :title="tr('Alertas e pedidos')"
      :aria-expanded="open"
      @click="toggle"
    >
      <ShellIcon name="bell" :size="18" />
      <span v-if="total > 0" class="bell-badge" aria-hidden="true">{{ total > 9 ? '9+' : total }}</span>
    </button>
    <Transition name="dropdown">
      <div v-show="open" class="shell-menu bell-menu">
        <template v-if="healthAlerts.length">
          <span class="shell-menu-label">{{ tr('Alertas do sistema') }}</span>
          <button v-for="a in healthAlerts" :key="a.key" type="button" class="bell-item" @click="openHealth">
            <span class="bell-item-meta">{{ a.title }}</span>
            <span class="bell-item-text">{{ a.summary }}</span>
          </button>
        </template>
        <span class="shell-menu-label">{{ tr('Feedback por tratar') }}</span>
        <p v-if="!inboxItems.length" class="bell-empty">{{ tr('Está tudo em dia') }}</p>
        <button v-for="t in inboxItems" :key="t.id" type="button" class="bell-item" @click="openTicket(t.id)">
          <span class="bell-item-meta">{{ feedbackTypeLabel(t.type) }} · {{ t.userName }} · {{ formatDayTime(t.createdAt) }}</span>
          <span class="bell-item-text">{{ t.message }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.admin-bell {
  position: relative;
}
.bell-badge {
  position: absolute;
  top: 0;
  right: -2px;
  box-sizing: content-box;
  min-width: 8px;
  height: 16px;
  padding: 0 4px;
  border: 2px solid var(--color-header-bg);
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: #fff;
  font-size: 0.625rem;
  font-weight: var(--weight-bold);
  line-height: 16px;
  text-align: center;
  pointer-events: none;
}
.bell-menu {
  width: 360px;
  max-height: min(480px, 75vh);
  overflow-y: auto;
}
.bell-empty {
  margin: 0;
  padding: var(--space-5) var(--space-4);
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.bell-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 10px;
  border: none;
  border-radius: 6px;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.bell-item:hover {
  background: var(--color-surface-hover);
}
.bell-item:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}
.bell-item-meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.bell-item-text {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-strong);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
@media (max-width: 768px) {
  .bell-menu {
    position: fixed;
    top: calc(56px + 4px);
    left: var(--space-2);
    right: var(--space-2);
    width: auto;
  }
}
</style>
