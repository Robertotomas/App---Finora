<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BaseModal from './BaseModal.vue'
import BaseSelect from './BaseSelect.vue'
import ImagePicker from './ImagePicker.vue'
import UiButton from './ui/UiButton.vue'
import UiSkeleton from './ui/UiSkeleton.vue'
import SegmentedControl from './ui/SegmentedControl.vue'
import EmptyState from './ui/EmptyState.vue'
import { feedbackApi } from '@/api/feedback'
import { apiErrorMessage } from '@/api/admin'
import { useToast } from '@/composables/useToast'
import { FEEDBACK_TYPE_OPTIONS, feedbackStatusBadge, feedbackTypeLabel, formatDay, type FeedbackTicket, type FeedbackType } from '@/types/feedback'

/** Enviar feedback e ver as respostas. `ticketId` (vindo do aviso no sino) abre logo esse pedido. */
const props = defineProps<{ ticketId?: string }>()
const emit = defineEmits<{ close: [] }>()

const MAX = 4000
const route = useRoute()
const toast = useToast()

const tab = ref<'new' | 'mine'>(props.ticketId ? 'mine' : 'new')
const openId = ref(props.ticketId ?? '')
const tickets = ref<FeedbackTicket[] | null>(null)
const loadFailed = ref(false)

const type = ref<FeedbackType | ''>('')
const message = ref('')
const screenshot = ref<Blob | null>(null)
const errors = ref<{ type?: string; message?: string; send?: string }>({})
const sending = ref(false)

const openTicket = computed(() => tickets.value?.find((t) => t.id === openId.value) ?? null)
const title = computed(() => (openTicket.value ? feedbackTypeLabel(openTicket.value.type) : tr('Enviar feedback')))

async function load() {
  loadFailed.value = false
  try {
    tickets.value = (await feedbackApi.getMine()).data
  } catch {
    loadFailed.value = true
  }
}
onMounted(load)

function startNew() {
  openId.value = ''
  tab.value = 'new'
}

async function submit() {
  errors.value = {
    type: type.value === '' ? tr('Escolha o tipo de pedido') : undefined,
    message: message.value.trim() ? undefined : tr('Escreva a sua mensagem'),
  }
  if (errors.value.type || errors.value.message || sending.value) return

  sending.value = true
  try {
    const { data } = await feedbackApi.create({
      type: type.value as FeedbackType,
      message: message.value.trim(),
      page: route.path,
      screenshot: screenshot.value,
    })
    if (data.screenshotSaved) toast.success(tr('Pedido enviado. Obrigado!'))
    else toast.info(tr('Pedido enviado, mas não foi possível guardar a imagem.'))
    tickets.value = [data.ticket, ...(tickets.value ?? [])]
    type.value = ''
    message.value = ''
    screenshot.value = null
    tab.value = 'mine'
  } catch (e) {
    errors.value = { send: apiErrorMessage(e, tr('Não foi possível enviar o pedido. Tente novamente.')) }
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <BaseModal :title="title" :close-on-backdrop="false" @close="emit('close')">
    <!-- Um pedido -->
    <div v-if="openTicket" class="modal-form">
      <div class="fb-meta">
        <span class="ui-badge" :class="`ui-badge--${feedbackStatusBadge(openTicket).tone}`">{{ feedbackStatusBadge(openTicket).label }}</span>
        <span>{{ formatDay(openTicket.createdAt) }}</span>
      </div>
      <section class="fb-block">
        <h3 class="ui-label">{{ tr('O seu pedido') }}</h3>
        <p class="fb-text">{{ openTicket.message }}</p>
      </section>
      <section v-if="openTicket.reply" class="fb-block">
        <h3 class="ui-label">{{ tr('A nossa resposta') }}</h3>
        <p class="fb-text">{{ openTicket.reply }}</p>
      </section>
      <p v-else class="hint">{{ tr('Avisamos por email e nas notificações quando respondermos.') }}</p>
    </div>

    <div v-else class="modal-form">
      <SegmentedControl
        v-model="tab"
        :options="[{ value: 'new', label: tr('Novo pedido') }, { value: 'mine', label: tr('Os meus pedidos') }]"
        :aria-label="tr('Feedback')"
      />

      <form v-if="tab === 'new'" id="feedback-form" class="modal-form" @submit.prevent="submit">
        <div class="form-group">
          <label>{{ tr('Tipo de pedido') }}</label>
          <BaseSelect v-model="type" :options="FEEDBACK_TYPE_OPTIONS" :placeholder="tr('Escolha uma opção')" :error="!!errors.type" />
          <span v-if="errors.type" class="error-text" role="alert">{{ errors.type }}</span>
        </div>
        <div class="form-group">
          <label for="fb-message">{{ tr('Mensagem') }}</label>
          <textarea
            id="fb-message"
            v-model="message"
            class="input fb-textarea"
            :class="{ 'input-error': errors.message }"
            :maxlength="MAX"
            rows="6"
            :placeholder="tr('Conte-nos o que aconteceu ou o que gostaria de ver na app')"
          />
          <span v-if="errors.message" class="error-text" role="alert">{{ errors.message }}</span>
        </div>
        <div class="form-group">
          <span class="form-label">{{ tr('Imagem') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></span>
          <ImagePicker v-model="screenshot" :label="tr('Juntar captura de ecrã')" />
          <span v-if="screenshot" class="hint">{{ tr('Confirme que a imagem não mostra dados que não quer partilhar.') }}</span>
        </div>
        <p class="hint">{{ tr('Enviamos também a página onde está, o seu plano, o browser e o idioma. Nunca enviamos os seus dados financeiros.') }}</p>
        <p v-if="errors.send" class="error-text" role="alert">{{ errors.send }}</p>
      </form>

      <template v-else>
        <div v-if="loadFailed" class="fb-failed">
          <span>{{ tr('Não foi possível carregar os pedidos.') }}</span>
          <UiButton variant="secondary" size="sm" @click="load">{{ tr('Tentar novamente') }}</UiButton>
        </div>
        <div v-else-if="!tickets" class="modal-form" role="status" :aria-label="tr('A carregar')">
          <UiSkeleton v-for="i in 3" :key="i" height="56px" />
        </div>
        <EmptyState v-else-if="!tickets.length" compact :title="tr('Ainda não enviou nenhum pedido')" />
        <ul v-else class="fb-list">
          <li v-for="t in tickets" :key="t.id">
            <button type="button" class="fb-item" @click="openId = t.id">
              <span class="fb-item-main">
                <span class="fb-item-title">{{ feedbackTypeLabel(t.type) }} · {{ formatDay(t.createdAt) }}</span>
                <span class="fb-item-text">{{ t.message }}</span>
              </span>
              <span class="ui-badge" :class="`ui-badge--${feedbackStatusBadge(t).tone}`">{{ feedbackStatusBadge(t).label }}</span>
            </button>
          </li>
        </ul>
      </template>
    </div>

    <template v-if="openTicket" #footer>
      <UiButton variant="secondary" @click="openId = ''; tab = 'mine'">{{ tr('Voltar') }}</UiButton>
      <UiButton @click="startNew">{{ tr('Enviar novo pedido') }}</UiButton>
    </template>
    <template v-else-if="tab === 'new'" #footer>
      <UiButton variant="secondary" :disabled="sending" @click="emit('close')">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="feedback-form" :loading="sending">{{ tr('Enviar') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.fb-textarea {
  min-height: 130px;
}
.fb-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.fb-block {
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.fb-block h3 {
  margin: 0 0 var(--space-2);
}
.fb-text {
  margin: 0;
  font-size: var(--text-base);
  line-height: 1.55;
  color: var(--color-text-strong);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.fb-failed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-sm);
}
.fb-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.fb-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--transition-fast);
}
.fb-item:hover {
  background: var(--color-surface-hover);
}
.fb-item:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.fb-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fb-item-title {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.fb-item-text {
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-strong);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
