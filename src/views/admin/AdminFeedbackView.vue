<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseModal from '@/components/BaseModal.vue'
import BaseSelect from '@/components/BaseSelect.vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import FilterChips from '@/components/ui/FilterChips.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { adminApi, adminUnlocked, apiErrorMessage } from '@/api/admin'
import { inboxCount, refreshInbox } from '@/api/adminInbox'
import { useToast } from '@/composables/useToast'
import {
  FEEDBACK_TYPE_OPTIONS, FeedbackStatus, feedbackStatusBadge, feedbackTypeLabel, formatDayTime,
  type AdminFeedbackTicket, type FeedbackType,
} from '@/types/feedback'

const PAGE_SIZE = 25
const route = useRoute()
const router = useRouter()
const toast = useToast()

const status = ref<FeedbackStatus | 'all'>(FeedbackStatus.New)
const type = ref<FeedbackType | ''>('')
const page = ref(1)
const items = ref<AdminFeedbackTicket[] | null>(null)
const total = ref(0)
const counts = ref<Record<string, number>>({})
const loadError = ref('')
let seq = 0

const chips = computed(() => {
  const n = (s: FeedbackStatus) => counts.value[s] ?? 0
  return [
    { value: FeedbackStatus.New, label: tr('Novos'), count: n(FeedbackStatus.New) },
    { value: FeedbackStatus.InProgress, label: tr('Em análise'), count: n(FeedbackStatus.InProgress) },
    { value: FeedbackStatus.Closed, label: tr('Fechados'), count: n(FeedbackStatus.Closed) },
    { value: 'all' as const, label: tr('Todos'), count: Object.values(counts.value).reduce((a, b) => a + b, 0) },
  ]
})
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function load() {
  const mine = ++seq
  loadError.value = ''
  try {
    const data = await adminApi.listFeedback({
      status: status.value === 'all' ? undefined : status.value,
      type: type.value === '' ? undefined : type.value,
      page: page.value,
    })
    if (mine !== seq) return
    items.value = data.items
    total.value = data.total
    counts.value = data.countsByStatus
  } catch (e) {
    if (mine === seq) loadError.value = apiErrorMessage(e, tr('Não foi possível carregar os pedidos.'))
  }
}
watch([status, type], () => {
  if (page.value !== 1) page.value = 1
  else load()
})
watch(page, load)
watch(adminUnlocked, (v) => { if (v) load() })

// ── Pedido aberto ──
const ticket = ref<AdminFeedbackTicket | null>(null)
const reply = ref('')
const confirming = ref(false)
const busy = ref(false)
const error = ref('')
const shot = ref('')

function clearShot() {
  URL.revokeObjectURL(shot.value)
  shot.value = ''
}
onBeforeUnmount(clearShot)

async function open(id: string) {
  try {
    ticket.value = await adminApi.getFeedback(id)
  } catch (e) {
    toast.error(apiErrorMessage(e, tr('Não foi possível abrir o pedido.')))
    return
  }
  reply.value = ''
  confirming.value = false
  error.value = ''
  clearShot()
  if (!ticket.value.hasScreenshot) return
  try {
    const blob = await adminApi.getScreenshot(id)
    if (ticket.value?.id === id) shot.value = URL.createObjectURL(blob)
  } catch {
    error.value = tr('Não foi possível carregar a imagem.')
  }
}

function close() {
  if (busy.value) return
  ticket.value = null
  clearShot()
  if (route.query.ticket) router.replace({ query: {} })
}

async function run(action: () => Promise<void>, done: string) {
  busy.value = true
  error.value = ''
  try {
    await action()
    toast.success(done)
    busy.value = false
    close()
    load()
    refreshInbox()
  } catch (e) {
    error.value = apiErrorMessage(e, tr('Não foi possível guardar. Tente novamente.'))
  } finally {
    busy.value = false
  }
}

const setStatus = (s: FeedbackStatus) => run(() => adminApi.setStatus(ticket.value!.id, s), tr('Estado atualizado'))
async function send() {
  await run(() => adminApi.reply(ticket.value!.id, reply.value.trim()), tr('Resposta enviada'))
  confirming.value = false // se falhou, o erro aparece no pedido, com o texto intacto
}

onMounted(load)
watch(inboxCount, load) // chegou um pedido novo com a página aberta
// Link do email ou clique no sino
watch(() => route.query.ticket, (id) => { if (typeof id === 'string') open(id) }, { immediate: true })
</script>

<template>
  <PageHeader :title="tr('Feedback')" />
  <div class="ui-toolbar">
    <FilterChips v-model="status" :options="chips" :aria-label="tr('Estado')" />
    <BaseSelect
      v-model="type"
      class="type-filter"
      :options="[{ value: '', label: tr('Todos os tipos') }, ...FEEDBACK_TYPE_OPTIONS]"
      :aria-label="tr('Tipo de pedido')"
    />
  </div>

  <UiCard v-if="loadError">
    <EmptyState :title="loadError"><UiButton variant="secondary" @click="load">{{ tr('Tentar novamente') }}</UiButton></EmptyState>
  </UiCard>
  <PageSkeleton v-else-if="!items" :toolbar="false" />
  <UiCard v-else-if="!items.length"><EmptyState :title="tr('Não há pedidos aqui')" /></UiCard>
  <UiCard v-else flush>
    <div v-scroll-focus class="ui-table-wrap">
      <table class="ui-table">
        <thead>
          <tr>
            <th>{{ tr('Mensagem') }}</th>
            <th>{{ tr('Tipo') }}</th>
            <th>{{ tr('De') }}</th>
            <th>{{ tr('Data') }}</th>
            <th>{{ tr('Estado') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in items" :key="t.id" class="row" @click="open(t.id)">
            <td class="cell-message"><button type="button" class="row-btn" @click.stop="open(t.id)">{{ t.message }}</button></td>
            <td>{{ feedbackTypeLabel(t.type) }}</td>
            <td>{{ t.userName }}</td>
            <td class="nowrap">{{ formatDayTime(t.createdAt) }}</td>
            <td><span class="ui-badge" :class="`ui-badge--${feedbackStatusBadge(t).tone}`">{{ feedbackStatusBadge(t).label }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </UiCard>
  <div v-if="pageCount > 1" class="pager">
    <UiButton variant="secondary" size="sm" :disabled="page === 1" @click="page--">{{ tr('Página anterior') }}</UiButton>
    <span>{{ page }} / {{ pageCount }}</span>
    <UiButton variant="secondary" size="sm" :disabled="page === pageCount" @click="page++">{{ tr('Página seguinte') }}</UiButton>
  </div>

  <BaseModal v-if="ticket" size="lg" :title="feedbackTypeLabel(ticket.type)" :subtitle="`${ticket.userName} · ${ticket.userEmail}`" :close-on-backdrop="false" @close="close">
    <div class="modal-form">
      <p class="t-text">{{ ticket.message }}</p>
      <a v-if="shot" :href="shot" target="_blank" rel="noopener"><img :src="shot" :alt="tr('Captura de ecrã')" class="t-shot" /></a>
      <dl class="t-meta">
        <div><dt>{{ tr('Enviado em') }}</dt><dd>{{ formatDayTime(ticket.createdAt) }}</dd></div>
        <div><dt>{{ tr('Página') }}</dt><dd>{{ ticket.page || '—' }}</dd></div>
        <div><dt>{{ tr('Plano') }}</dt><dd>{{ ticket.plan || '—' }}</dd></div>
        <div><dt>{{ tr('Idioma') }}</dt><dd>{{ ticket.language === 'en' ? tr('Inglês') : tr('Português') }}</dd></div>
        <div class="wide"><dt>{{ tr('Browser') }}</dt><dd>{{ ticket.browser || '—' }}</dd></div>
      </dl>

      <section v-if="ticket.reply" class="t-reply">
        <h3 class="ui-label">{{ tr('Resposta enviada em {0}', [formatDayTime(ticket.repliedAt!)]) }}</h3>
        <p class="t-text">{{ ticket.reply }}</p>
      </section>
      <div v-else class="form-group">
        <label for="admin-reply">{{ tr('Resposta') }}</label>
        <textarea id="admin-reply" v-model="reply" class="input" rows="6" maxlength="4000" />
        <span class="hint">{{ tr('Escreva no idioma do utilizador.') }}</span>
      </div>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    </div>

    <template v-if="!ticket.reply" #footer>
        <UiButton v-if="ticket.status === FeedbackStatus.Closed" variant="secondary" :disabled="busy" @click="setStatus(FeedbackStatus.New)">{{ tr('Reabrir') }}</UiButton>
        <UiButton v-else variant="secondary" :disabled="busy" @click="setStatus(FeedbackStatus.Closed)">{{ tr('Fechar sem responder') }}</UiButton>
        <UiButton v-if="ticket.status === FeedbackStatus.New" variant="secondary" :disabled="busy" @click="setStatus(FeedbackStatus.InProgress)">{{ tr('Pôr em análise') }}</UiButton>
        <UiButton :disabled="!reply.trim() || busy" @click="confirming = true">{{ tr('Responder') }}</UiButton>
    </template>
  </BaseModal>

  <BaseModal v-if="ticket && confirming" size="sm" :title="tr('Enviar esta resposta?')" @close="busy || (confirming = false)">
    <p class="confirm-text">{{ tr('{0} recebe-a por email e nas notificações. Depois de enviada não pode ser alterada e o pedido fica fechado.', [ticket.userName]) }}</p>
    <template #footer>
      <UiButton variant="secondary" :disabled="busy" @click="confirming = false">{{ tr('Cancelar') }}</UiButton>
      <UiButton :loading="busy" @click="send">{{ tr('Enviar resposta') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.type-filter {
  width: 220px;
}
.row {
  cursor: pointer;
}
.cell-message {
  max-width: 380px;
}
.row-btn {
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-weight: var(--weight-medium);
  color: var(--color-text-strong);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.row-btn:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
  border-radius: 4px;
}
.nowrap {
  white-space: nowrap;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
  margin-top: var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.t-text {
  margin: 0;
  font-size: var(--text-base);
  line-height: 1.55;
  color: var(--color-text-strong);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.t-shot {
  display: block;
  max-width: 100%;
  max-height: 280px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
.t-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
}
.t-meta dt {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.t-meta dd {
  margin: 2px 0 0;
  overflow-wrap: anywhere;
}
.t-meta .wide {
  grid-column: 1 / -1;
}
.confirm-text {
  margin: 0;
  font-size: var(--text-base);
  line-height: 1.5;
}
.t-reply h3 {
  margin: 0 0 var(--space-2);
}
</style>
