<script setup lang="ts">
import { tr } from '@/i18n'
import { onMounted, onUnmounted, ref } from 'vue'
import ShellIcon from '@/components/shell/ShellIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import AnnouncementCard from '@/components/AnnouncementCard.vue'
import { announcementImageSrc, announcementsApi } from '@/api/announcements'
import type { Announcement } from '@/types/announcement'

/** Novidades no header: um ponto avisa que há algo por ler; nunca se abre sozinho. */
const open = ref(false)
const items = ref<Announcement[] | null>(null)
const failed = ref(false)
const unread = ref(0)

async function load() {
  failed.value = false
  try {
    const { data } = await announcementsApi.list()
    items.value = data.items
    unread.value = data.unreadCount
  } catch {
    failed.value = true
  }
}

async function toggle() {
  open.value = !open.value
  if (!open.value) return
  await load() // pode ter saído alguma coisa desde que a página abriu
  if (unread.value > 0) {
    unread.value = 0 // as novas continuam marcadas na lista até à próxima abertura
    announcementsApi.markSeen().catch(() => {})
  }
}

function onOutside(e: MouseEvent) {
  if (open.value && !(e.target as Element).closest('.news-menu')) open.value = false
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  load()
  document.addEventListener('click', onOutside, true)
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  document.removeEventListener('click', onOutside, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="news-menu">
    <button
      type="button"
      class="shell-icon-btn"
      :class="{ 'is-open': open }"
      :aria-label="unread > 0 ? tr('Novidades ({0} por ler)', [unread]) : tr('Novidades')"
      :title="tr('Novidades')"
      :aria-expanded="open"
      @click.stop="toggle"
    >
      <ShellIcon name="megaphone" :size="18" />
      <span v-if="unread > 0" class="news-unread" aria-hidden="true" />
    </button>
    <Transition name="dropdown">
      <div v-show="open" class="shell-menu news-dropdown">
        <div class="news-header">{{ tr('Novidades') }}</div>
        <div class="news-scroll">
          <p v-if="failed && !items" class="news-info">{{ tr('Não foi possível carregar as novidades.') }}</p>
          <div v-else-if="!items" role="status" :aria-label="tr('A carregar')"><UiSkeleton height="72px" /></div>
          <p v-else-if="!items.length" class="news-info">{{ tr('Ainda não há novidades. Vamos contar aqui o que muda na app.') }}</p>
          <template v-else>
            <AnnouncementCard
              v-for="a in items"
              :key="a.id"
              class="news-entry"
              :tag="a.tag"
              :title="a.title"
              :body="a.body"
              :date="a.publishedAt"
              :link-url="a.linkUrl"
              :image-src="a.imageUrl ? announcementImageSrc(a.imageUrl) : null"
              :is-new="a.isNew"
              @navigate="open = false"
            />
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.news-menu {
  position: relative;
}
.news-unread {
  position: absolute;
  top: 5px;
  right: 5px;
  box-sizing: content-box;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  border: 2px solid var(--color-header-bg);
  background: var(--color-danger);
}
.news-dropdown {
  width: 380px;
  max-height: min(560px, 75vh);
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
}
.news-header {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
  flex-shrink: 0;
}
.news-scroll {
  overflow-y: auto;
  padding: var(--space-4);
  scrollbar-width: thin;
  scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
}
.news-entry + .news-entry {
  margin-top: var(--space-4);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border-subtle);
}
.news-info {
  margin: 0;
  padding: var(--space-4) 0;
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
@media (max-width: 768px) {
  .news-dropdown {
    position: fixed;
    top: calc(56px + 4px);
    left: var(--space-2);
    right: var(--space-2);
    width: auto;
  }
}
</style>
