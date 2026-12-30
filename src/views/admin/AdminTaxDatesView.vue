<script setup lang="ts">
/** Backoffice: datas fiscais que aparecem no Calendário de todos os utilizadores. */
import { tr } from '@/i18n'
import { computed, onMounted, ref, watch } from 'vue'
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal.vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import TaxDateFormModal from '@/components/admin/TaxDateFormModal.vue'
import ActionMenu, { type ActionMenuItem } from '@/components/ui/ActionMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import FilterChips from '@/components/ui/FilterChips.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { adminApi, adminUnlocked, apiErrorMessage } from '@/api/admin'
import { useToast } from '@/composables/useToast'
import { formatDay } from '@/types/feedback'
import { TAX_CALENDAR_LABELS, nextYear, type AdminTaxDate, type SaveTaxDateRequest } from '@/types/taxDate'

const toast = useToast()
const items = ref<AdminTaxDate[] | null>(null)
const loadError = ref('')
/** null = fechado */
const form = ref<{ id: string | null; initial: SaveTaxDateRequest | null } | null>(null)
const toDelete = ref<AdminTaxDate | null>(null)
const busy = ref(false)
/** 0 = todos os anos */
const year = ref(0)

async function load() {
  loadError.value = ''
  try {
    items.value = await adminApi.listTaxDates()
  } catch (e) {
    loadError.value = apiErrorMessage(e, tr('Não foi possível carregar as datas fiscais.'))
  }
}
onMounted(load)
watch(adminUnlocked, (v) => { if (v) load() })

const yearOf = (t: AdminTaxDate) => Number(t.date.slice(0, 4))
const years = computed(() => [...new Set((items.value ?? []).map(yearOf))])
const yearOptions = computed(() => [
  { value: 0, label: tr('Todos'), count: items.value?.length ?? 0 },
  ...years.value.map((y) => ({ value: y, label: String(y), count: items.value!.filter((t) => yearOf(t) === y).length })),
])
// O ano filtrado pode ficar vazio (última data eliminada): volta a mostrar todos.
watch(years, (list) => { if (!list.includes(year.value)) year.value = 0 })
const rows = computed(() => (items.value ?? []).filter((t) => !year.value || yearOf(t) === year.value))
const taxes = computed(() => [...new Set((items.value ?? []).map((t) => t.tax))].sort())
const subtitle = computed(() =>
  years.value.length
    ? tr('O que aparece no Calendário de todos os utilizadores. Há datas até {0}.', [years.value[years.value.length - 1]])
    : tr('O que aparece no Calendário de todos os utilizadores.'),
)

function menu(t: AdminTaxDate): ActionMenuItem[] {
  const { id, ...values } = t
  return [
    { label: tr('Editar'), onSelect: () => { form.value = { id, initial: values } } },
    { label: tr('Copiar para {0}', [yearOf(t) + 1]), onSelect: () => { form.value = { id: null, initial: { ...values, date: nextYear(t.date) } } } },
    { label: tr('Eliminar'), danger: true, onSelect: () => { toDelete.value = t } },
  ]
}

function onSaved() {
  form.value = null
  toast.success(tr('Data fiscal guardada'))
  load()
}

async function remove() {
  if (!toDelete.value) return
  busy.value = true
  try {
    await adminApi.deleteTaxDate(toDelete.value.id)
    toDelete.value = null
    toast.success(tr('Data fiscal eliminada'))
    await load()
  } catch (e) {
    toast.error(apiErrorMessage(e, tr('Não foi possível guardar. Tente novamente.')))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <PageHeader :title="tr('Datas fiscais')" :subtitle="subtitle">
    <template #actions><UiButton @click="form = { id: null, initial: null }">{{ tr('Adicionar data') }}</UiButton></template>
  </PageHeader>

  <UiCard v-if="loadError">
    <EmptyState :title="loadError"><UiButton variant="secondary" @click="load">{{ tr('Tentar novamente') }}</UiButton></EmptyState>
  </UiCard>
  <PageSkeleton v-else-if="!items" />
  <UiCard v-else-if="!items.length">
    <EmptyState :title="tr('Ainda não há datas fiscais')" :description="tr('As que adicionar aparecem logo no Calendário de todos.')" />
  </UiCard>
  <template v-else>
    <FilterChips v-model="year" class="years" :options="yearOptions" :aria-label="tr('Ano')" />
    <UiCard flush>
      <div v-scroll-focus class="ui-table-wrap">
        <table class="ui-table">
          <thead>
            <tr>
              <th>{{ tr('Imposto') }}</th>
              <th>{{ tr('Data') }}</th>
              <th>{{ tr('Título') }}</th>
              <th>{{ tr('Onde aparece') }}</th>
              <th>{{ tr('Fonte oficial') }}</th>
              <th><span class="sr-only">{{ tr('Mais ações') }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in rows" :key="t.id">
              <td><span class="ui-badge">{{ t.tax }}</span></td>
              <td class="date">{{ formatDay(`${t.date}T00:00:00`) }}</td>
              <td class="title">{{ t.titlePt }}</td>
              <td>{{ TAX_CALENDAR_LABELS[t.calendar] }}</td>
              <td>
                <a v-if="t.sourceUrl" :href="t.sourceUrl" target="_blank" rel="noopener noreferrer" class="source">{{ tr('Abrir') }}</a>
                <span v-else class="missing">{{ tr('Sem fonte') }}</span>
              </td>
              <td class="num"><ActionMenu :items="menu(t)" :aria-label="tr('Opções de {0}', [t.titlePt])" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </UiCard>
  </template>

  <TaxDateFormModal v-if="form" :id="form.id" :initial="form.initial" :taxes="taxes" @close="form = null" @saved="onSaved" />
  <ConfirmDeleteModal
    :open="!!toDelete"
    :title="tr('Eliminar data fiscal')"
    :message="toDelete ? tr('«{0}», de {1}, deixa de aparecer no Calendário de todos os utilizadores.', [toDelete.titlePt, formatDay(`${toDelete.date}T00:00:00`)]) : ''"
    :loading="busy"
    @close="toDelete = null"
    @confirm="remove"
  />
</template>

<style scoped>
.years {
  margin-bottom: var(--space-4);
}
.title {
  color: var(--color-text-strong);
  font-weight: var(--weight-medium);
}
.date {
  white-space: nowrap;
}
.source {
  color: var(--color-primary-text);
  font-weight: var(--weight-medium);
}
.source:focus-visible {
  outline: none;
  border-radius: 4px;
  box-shadow: var(--focus-ring);
}
.missing {
  color: var(--color-text-muted);
}
</style>
