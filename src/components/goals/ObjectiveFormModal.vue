<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, ref, watch } from 'vue'
import BaseModal from '@/components/BaseModal.vue'
import DatePicker from '@/components/DatePicker.vue'
import UiButton from '@/components/ui/UiButton.vue'
import type { CreateSavingsObjectiveRequest, SavingsObjectiveActive } from '@/types/objective'

const DEFAULT_NOTICE_PERCENT = 100

const props = defineProps<{
  open: boolean
  /** null = objetivo novo. */
  objective: SavingsObjectiveActive | null
  /** Poupança disponível para objetivos: diz se a percentagem do aviso já está atingida. */
  available: number
  loading: boolean
}>()
const emit = defineEmits<{ close: []; submit: [payload: CreateSavingsObjectiveRequest] }>()

const name = ref('')
const target = ref<number | '' | null>(null)
const targetDate = ref('')
const notify = ref(true)
const percent = ref<number | ''>(DEFAULT_NOTICE_PERCENT)
const errors = ref<{ name?: string; target?: string; percent?: string }>({})

watch(() => props.open, (open) => {
  if (!open) return
  const goal = props.objective
  errors.value = {}
  name.value = goal?.name ?? ''
  target.value = goal?.targetAmount ?? null
  targetDate.value = goal?.targetDate ?? ''
  notify.value = goal ? goal.notifyAtPercent != null : true
  percent.value = goal?.notifyAtPercent ?? DEFAULT_NOTICE_PERCENT
}, { immediate: true })

/** Progresso atual, se já chegar à percentagem do aviso (que então não sai). */
const alreadyAt = computed<number | null>(() => {
  const amount = Number(target.value)
  const chosen = Number(percent.value)
  if (!(amount > 0) || !(chosen >= 1)) return null
  const progress = Math.min(100, (Math.max(0, props.available) / amount) * 100)
  return progress >= chosen ? Math.floor(progress) : null
})

function submit() {
  const amount = Number(target.value)
  const chosen = Number(percent.value)
  const validPercent = Number.isInteger(chosen) && chosen >= 1 && chosen <= 100
  errors.value = {
    ...(name.value.trim() ? {} : { name: tr('O nome é obrigatório') }),
    ...(amount > 0 ? {} : { target: tr('Indique um valor superior a zero') }),
    ...(!notify.value || validPercent ? {} : { percent: tr('Indique um número inteiro entre 1 e 100') }),
  }
  if (Object.keys(errors.value).length) return
  emit('submit', {
    name: name.value.trim(),
    targetAmount: amount,
    targetDate: targetDate.value || null,
    notifyAtPercent: notify.value ? chosen : null,
  })
}

function close() {
  if (!props.loading) emit('close')
}
</script>

<template>
  <BaseModal
    v-if="open"
    :title="objective ? tr('Editar objetivo') : tr('Novo objetivo')"
    size="sm"
    :close-on-backdrop="false"
    @close="close"
  >
    <form id="objective-form" class="modal-form" novalidate @submit.prevent="submit">
      <div class="form-group">
        <label for="objective-name">{{ tr('Nome do objetivo') }}</label>
        <input
          id="objective-name"
          v-model="name"
          type="text"
          maxlength="200"
          class="input"
          :class="{ 'input-error': errors.name }"
          :placeholder="tr('Ex.: Viagem, fundo de emergência…')"
        />
        <span v-if="errors.name" class="error-text">{{ errors.name }}</span>
      </div>
      <div class="form-group">
        <label for="objective-target">{{ tr('Valor alvo') }}</label>
        <div class="amount-wrap">
          <input
            id="objective-target"
            v-model.number="target"
            type="number"
            min="0.01"
            step="0.01"
            class="input amount-input"
            :class="{ 'input-error': errors.target }"
            :placeholder="tr('0,00')"
          />
          <span class="amount-suffix">€</span>
        </div>
        <span v-if="errors.target" class="error-text">{{ errors.target }}</span>
      </div>
      <div class="form-group">
        <div class="date-label">
          <span class="form-label">{{ tr('Atingir até') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></span>
          <button v-if="targetDate" type="button" class="clear-date" @click="targetDate = ''">{{ tr('Limpar') }}</button>
        </div>
        <DatePicker v-model="targetDate" :years-ahead="40" :placeholder="tr('Selecione uma data')" />
      </div>
      <div class="form-group">
        <div class="notice">
          <label class="checkbox-row">
            <input v-model="notify" type="checkbox" />
            {{ tr('Avisar quando chegar a') }}
          </label>
          <div class="amount-wrap notice-percent">
            <input
              v-model.number="percent"
              type="number"
              min="1"
              max="100"
              step="1"
              class="input amount-input"
              :class="{ 'input-error': errors.percent }"
              :disabled="!notify"
              :aria-label="tr('Percentagem do aviso')"
            />
            <span class="amount-suffix">%</span>
          </div>
        </div>
        <span v-if="errors.percent" class="error-text">{{ errors.percent }}</span>
        <span v-else-if="notify" class="hint">
          {{ alreadyAt === null
            ? tr('Recebe um aviso no sino.')
            : tr('O objetivo já está nos {0}%, por isso este aviso não será enviado.', [alreadyAt]) }}
        </span>
      </div>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="loading" @click="close">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="objective-form" :loading="loading">{{ objective ? tr('Guardar') : tr('Criar objetivo') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.date-label,
.notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.notice-percent {
  flex: none;
  width: 92px;
}
.clear-date {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-primary-text);
  cursor: pointer;
}
.clear-date:hover { text-decoration: underline; }
</style>
