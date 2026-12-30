<script setup lang="ts">
import { tr } from '@/i18n'
import { onMounted, ref, watch } from 'vue'
import BaseModal from '@/components/BaseModal.vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import ActionMenu, { type ActionMenuItem } from '@/components/ui/ActionMenu.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import AnnouncementFormModal from '@/components/admin/AnnouncementFormModal.vue'
import { adminApi, adminUnlocked, apiErrorMessage } from '@/api/admin'
import { useToast } from '@/composables/useToast'
import { ANNOUNCEMENT_TAGS, type AdminAnnouncement } from '@/types/announcement'
import { formatDay } from '@/types/feedback'

type Action = 'publish' | 'unpublish' | 'delete'

const toast = useToast()
const items = ref<AdminAnnouncement[] | null>(null)
const loadError = ref('')
/** undefined = fechado; null = novidade nova */
const editing = ref<AdminAnnouncement | null | undefined>(undefined)
const pending = ref<{ action: Action; item: AdminAnnouncement } | null>(null)
const busy = ref(false)

const CONFIRM: Record<Action, { title: string; text: string; button: string; done: string }> = {
  publish: {
    title: tr('Publicar novidade'),
    text: tr('Todos os utilizadores passam a ver esta novidade.'),
    button: tr('Publicar'),
    done: tr('Novidade publicada'),
  },
  unpublish: {
    title: tr('Retirar novidade'),
    text: tr('Deixa de aparecer na app e volta a rascunho.'),
    button: tr('Retirar##novidade'),
    done: tr('Novidade retirada'),
  },
  delete: {
    title: tr('Eliminar novidade'),
    text: tr('A novidade é apagada de vez.'),
    button: tr('Eliminar'),
    done: tr('Novidade eliminada'),
  },
}

async function load() {
  loadError.value = ''
  try {
    items.value = await adminApi.listAnnouncements()
  } catch (e) {
    loadError.value = apiErrorMessage(e, tr('Não foi possível carregar as novidades.'))
  }
}
onMounted(load)
watch(adminUnlocked, (v) => { if (v) load() })

const tagOf = (a: AdminAnnouncement) => ANNOUNCEMENT_TAGS.find((t) => t.value === a.tag) ?? ANNOUNCEMENT_TAGS[0]

function menu(item: AdminAnnouncement): ActionMenuItem[] {
  const ask = (action: Action) => () => { pending.value = { action, item } }
  return [
    { label: tr('Editar'), onSelect: () => { editing.value = item } },
    item.publishedAt
      ? { label: tr('Retirar##novidade'), onSelect: ask('unpublish') }
      : { label: tr('Publicar'), onSelect: ask('publish') },
    { label: tr('Eliminar'), danger: true, onSelect: ask('delete') },
  ]
}

async function confirm() {
  if (!pending.value) return
  const { action, item } = pending.value
  busy.value = true
  try {
    if (action === 'delete') await adminApi.deleteAnnouncement(item.id)
    else await adminApi.setPublished(item.id, action === 'publish')
    toast.success(CONFIRM[action].done)
    pending.value = null
    await load()
  } catch (e) {
    toast.error(apiErrorMessage(e, tr('Não foi possível guardar. Tente novamente.')))
  } finally {
    busy.value = false
  }
}

function onSaved() {
  editing.value = undefined
  toast.success(tr('Novidade guardada'))
  load()
}
</script>

<template>
  <PageHeader :title="tr('Novidades')">
    <template #actions><UiButton @click="editing = null">{{ tr('Nova novidade') }}</UiButton></template>
  </PageHeader>

  <UiCard v-if="loadError">
    <EmptyState :title="loadError"><UiButton variant="secondary" @click="load">{{ tr('Tentar novamente') }}</UiButton></EmptyState>
  </UiCard>
  <PageSkeleton v-else-if="!items" :toolbar="false" />
  <UiCard v-else-if="!items.length">
    <EmptyState :title="tr('Ainda não criou nenhuma novidade')" :description="tr('Começa como rascunho e só aparece na app quando a publicar.')" />
  </UiCard>
  <UiCard v-else flush>
    <div v-scroll-focus class="ui-table-wrap">
      <table class="ui-table">
        <thead>
          <tr>
            <th>{{ tr('Título') }}</th>
            <th>{{ tr('Etiqueta') }}</th>
            <th>{{ tr('Estado') }}</th>
            <th><span class="sr-only">{{ tr('Mais ações') }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in items" :key="a.id">
            <td class="title">{{ a.titlePt }}</td>
            <td><span class="ui-badge" :class="`ui-badge--${tagOf(a).tone}`">{{ tagOf(a).label }}</span></td>
            <td>{{ a.publishedAt ? tr('Publicada em {0}', [formatDay(a.publishedAt)]) : tr('Rascunho') }}</td>
            <td class="num"><ActionMenu :items="menu(a)" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </UiCard>

  <AnnouncementFormModal v-if="editing !== undefined" :item="editing" @close="editing = undefined" @saved="onSaved" />

  <BaseModal v-if="pending" size="sm" :title="CONFIRM[pending.action].title" :subtitle="pending.item.titlePt" @close="pending = null">
    <p class="confirm-text">{{ CONFIRM[pending.action].text }}</p>
    <template #footer>
      <UiButton variant="secondary" :disabled="busy" @click="pending = null">{{ tr('Cancelar') }}</UiButton>
      <UiButton :variant="pending.action === 'delete' ? 'danger' : 'primary'" :loading="busy" @click="confirm">{{ CONFIRM[pending.action].button }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.title {
  font-weight: var(--weight-medium);
  color: var(--color-text-strong);
}
.confirm-text {
  margin: 0;
  font-size: var(--text-base);
  line-height: 1.5;
}
</style>
