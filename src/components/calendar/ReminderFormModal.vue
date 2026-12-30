<script setup lang="ts">
import { tr } from '@/i18n'
import { ref, watch } from 'vue'
import BaseModal from '@/components/BaseModal.vue'
import BaseSelect from '@/components/BaseSelect.vue'
import DatePicker from '@/components/DatePicker.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { DEFAULT_REMINDER_NOTICE, REMINDER_NOTICES, REMINDER_REPEAT_LABELS, ReminderRepeat, type Reminder, type SaveReminderRequest } from '@/types/reminder'

const props = defineProps<{
  open: boolean
  reminder: Reminder | null
  /** Data proposta num lembrete novo (yyyy-MM-dd). */
  defaultDate: string
  loading: boolean
}>()
const emit = defineEmits<{ close: []; submit: [payload: SaveReminderRequest] }>()

const title = ref('')
const notes = ref('')
const date = ref('')
const repeat = ref<ReminderRepeat>(ReminderRepeat.Never)
const notice = ref(DEFAULT_REMINDER_NOTICE)
const errors = ref<{ title?: string; date?: string }>({})

const repeatOptions = [ReminderRepeat.Never, ReminderRepeat.Monthly, ReminderRepeat.Annual]
  .map((value) => ({ value: value as number, label: REMINDER_REPEAT_LABELS[value] }))

watch(() => props.open, (open) => {
  if (!open) return
  errors.value = {}
  title.value = props.reminder?.title ?? ''
  notes.value = props.reminder?.notes ?? ''
  date.value = props.reminder?.date ?? props.defaultDate
  repeat.value = props.reminder?.repeat ?? ReminderRepeat.Never
  notice.value = props.reminder?.notifyDaysBefore ?? DEFAULT_REMINDER_NOTICE
}, { immediate: true })

function submit() {
  errors.value = {
    ...(title.value.trim() ? {} : { title: tr('Indique o título') }),
    ...(date.value ? {} : { date: tr('A data é obrigatória') }),
  }
  if (Object.keys(errors.value).length) return
  emit('submit', {
    title: title.value.trim(),
    notes: notes.value.trim() || null,
    date: date.value,
    repeat: repeat.value,
    notifyDaysBefore: notice.value,
  })
}

function close() {
  if (!props.loading) emit('close')
}
</script>

<template>
  <BaseModal
    v-if="open"
    :title="reminder ? tr('Editar lembrete') : tr('Adicionar lembrete')"
    size="sm"
    :close-on-backdrop="false"
    @close="close"
  >
    <form id="reminder-form" class="modal-form" @submit.prevent="submit">
      <div class="form-group">
        <label for="reminder-title">{{ tr('Título') }}</label>
        <input
          id="reminder-title"
          v-model="title"
          type="text"
          maxlength="120"
          class="input"
          :class="{ 'input-error': errors.title }"
          :placeholder="tr('Ex.: Renovar o seguro do carro')"
        />
        <span v-if="errors.title" class="error-text">{{ errors.title }}</span>
      </div>
      <div class="form-group">
        <label>{{ tr('Data') }}</label>
        <DatePicker v-model="date" :error="!!errors.date" :placeholder="tr('Selecione uma data')" />
        <span v-if="errors.date" class="error-text">{{ errors.date }}</span>
      </div>
      <div class="form-group">
        <label>{{ tr('Repetir') }}</label>
        <BaseSelect :model-value="repeat" :options="repeatOptions" @update:model-value="(v) => (repeat = Number(v))" />
      </div>
      <div class="form-group">
        <label>{{ tr('Avisar') }}</label>
        <BaseSelect :model-value="notice" :options="REMINDER_NOTICES" @update:model-value="(v) => (notice = Number(v))" />
        <span class="hint">{{ notice ? tr('Recebe dois avisos no sino: este e outro no próprio dia.') : tr('Recebe um aviso no sino.') }}</span>
      </div>
      <div class="form-group">
        <label for="reminder-notes">{{ tr('Notas (opcional)') }}</label>
        <textarea id="reminder-notes" v-model="notes" rows="3" maxlength="500" class="input" />
      </div>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="loading" @click="close">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="reminder-form" :loading="loading">{{ reminder ? tr('Guardar') : tr('Adicionar') }}</UiButton>
    </template>
  </BaseModal>
</template>
