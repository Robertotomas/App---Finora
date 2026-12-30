<script setup lang="ts">
/** Criar, editar ou duplicar uma data fiscal (backoffice). */
import { tr } from '@/i18n'
import { computed, ref } from 'vue'
import BaseModal from '@/components/BaseModal.vue'
import BaseSelect from '@/components/BaseSelect.vue'
import DatePicker from '@/components/DatePicker.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { adminApi, apiErrorMessage } from '@/api/admin'
import { TAX_CALENDAR_LABELS, TaxCalendar, type AdminTaxDate, type SaveTaxDateRequest } from '@/types/taxDate'

const props = defineProps<{
  /** null = data nova. */
  id: string | null
  /** Valores iniciais (a data a editar ou a duplicar). */
  initial: SaveTaxDateRequest | null
  /** Impostos que já existem, para os sugerir. */
  taxes: string[]
}>()
const emit = defineEmits<{ close: []; saved: [item: AdminTaxDate] }>()

const calendar = ref<TaxCalendar>(props.initial?.calendar ?? TaxCalendar.General)
const tax = ref(props.initial?.tax ?? '')
const date = ref(props.initial?.date ?? '')
const titlePt = ref(props.initial?.titlePt ?? '')
const detailPt = ref(props.initial?.detailPt ?? '')
const titleEn = ref(props.initial?.titleEn ?? '')
const detailEn = ref(props.initial?.detailEn ?? '')
const sourceUrl = ref(props.initial?.sourceUrl ?? '')
const saving = ref(false)
const error = ref('')

const calendarOptions = [TaxCalendar.General, TaxCalendar.SelfEmployed].map((value) => ({ value: value as number, label: TAX_CALENDAR_LABELS[value] }))
const valid = computed(() => tax.value.trim() && date.value && titlePt.value.trim())

async function save() {
  if (!valid.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    emit('saved', await adminApi.saveTaxDate(props.id, {
      calendar: calendar.value,
      tax: tax.value,
      date: date.value,
      titlePt: titlePt.value,
      detailPt: detailPt.value || null,
      titleEn: titleEn.value || null,
      detailEn: detailEn.value || null,
      sourceUrl: sourceUrl.value || null,
    }))
  } catch (e) {
    error.value = apiErrorMessage(e, tr('Não foi possível guardar. Tente novamente.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    size="lg"
    :title="id ? tr('Editar data fiscal') : tr('Adicionar data fiscal')"
    :subtitle="tr('Todos os utilizadores passam a ver a data assim que a guardar.')"
    :close-on-backdrop="false"
    @close="emit('close')"
  >
    <form id="tax-date-form" class="modal-form" @submit.prevent="save">
      <div class="form-row">
        <div class="form-group">
          <label for="td-tax">{{ tr('Imposto') }}</label>
          <input id="td-tax" v-model="tax" class="input" maxlength="40" required autocomplete="off" :placeholder="tr('Ex.: IRS')" />
          <div v-if="taxes.length" class="suggestions">
            <button v-for="t in taxes" :key="t" type="button" class="suggestion" :aria-pressed="t === tax" @click="tax = t">{{ t }}</button>
          </div>
        </div>
        <div class="form-group">
          <label>{{ tr('Data') }}</label>
          <DatePicker v-model="date" editable :placeholder="tr('Selecione uma data')" />
        </div>
      </div>
      <div class="form-group">
        <label>{{ tr('Onde aparece') }}</label>
        <BaseSelect :model-value="calendar" :options="calendarOptions" @update:model-value="(v) => (calendar = Number(v))" />
      </div>
      <div class="form-group">
        <label for="td-title-pt">{{ tr('Título em português') }}</label>
        <input id="td-title-pt" v-model="titlePt" class="input" maxlength="120" required />
      </div>
      <div class="form-group">
        <label for="td-detail-pt">{{ tr('Explicação em português') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
        <textarea id="td-detail-pt" v-model="detailPt" class="input" rows="2" maxlength="300" />
      </div>
      <div class="form-group">
        <label for="td-title-en">{{ tr('Título em inglês') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
        <input id="td-title-en" v-model="titleEn" class="input" maxlength="120" />
      </div>
      <div class="form-group">
        <label for="td-detail-en">{{ tr('Explicação em inglês') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
        <textarea id="td-detail-en" v-model="detailEn" class="input" rows="2" maxlength="300" />
        <span class="hint">{{ tr('Sem inglês, quem usa a app em inglês vê o texto em português.') }}</span>
      </div>
      <div class="form-group">
        <label for="td-source">{{ tr('Fonte oficial') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
        <input id="td-source" v-model="sourceUrl" class="input" maxlength="500" placeholder="https://" />
        <span class="hint">{{ tr('A página onde confirmou a data. Aparece como link no Calendário.') }}</span>
      </div>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="emit('close')">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="tax-date-form" :disabled="!valid" :loading="saving">{{ id ? tr('Guardar') : tr('Adicionar') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.suggestion {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-family: inherit;
  font-size: var(--text-xs);
  cursor: pointer;
}
.suggestion:hover,
.suggestion[aria-pressed='true'] {
  background: var(--color-selected);
  color: var(--color-selected-text);
}
.suggestion:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
</style>
