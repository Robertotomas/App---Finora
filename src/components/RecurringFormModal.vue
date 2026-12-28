<script setup lang="ts">
import { DECIMAL, tr } from '@/i18n'
import { ref, computed, watch, nextTick } from 'vue'
import BaseModal from './BaseModal.vue'
import BaseSelect from './BaseSelect.vue'
import AccountLogo from './AccountLogo.vue'
import CategorySelect from './CategorySelect.vue'
import BrandAutocomplete from './BrandAutocomplete.vue'
import UiButton from './ui/UiButton.vue'
import type { CreateRecurringTransactionRequest, RecurringTransaction } from '@/types/recurringTransaction'
import {
  RecurringFrequency,
  MONTH_LABELS,
  recurringOccurrencesPerYear,
  recurringPaymentMonths,
  shortMonthLabel,
  addMonths,
  recurringCanSplitAt,
  recurringHasFinancialChanges,
  type UpdateRecurringTransactionRequest
} from '@/types/recurringTransaction'
import {
  TransactionType,
  TransactionCategory,
  TransactionEntityType
} from '@/types/transaction'
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES } from '@/types/categoryMeta'
import type { Account } from '@/types/account'
import type { HouseholdMember } from '@/types/household'

const props = defineProps<{
  open: boolean
  recurring?: RecurringTransaction | null
  accounts: Account[]
  members?: HouseholdMember[]
  isCouple?: boolean
  currentUserId?: string
  loading?: boolean
  isTransfer?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [payload: CreateRecurringTransactionRequest & Pick<UpdateRecurringTransactionRequest, 'applyFromYear' | 'applyFromMonth'>]
}>()

const accountId = ref('')
const destinationAccountId = ref('')
const type = ref<TransactionType>(TransactionType.Expense)
const category = ref<TransactionCategory>(TransactionCategory.OtherExpense)
const amount = ref<number | null>(null)
const description = ref('')
const entityType = ref<TransactionEntityType>(TransactionEntityType.Entity)
const entityName = ref('')
const frequency = ref<RecurringFrequency>(RecurringFrequency.Monthly)
const spread = ref(true)
const referenceMonth = ref<number>(new Date().getMonth() + 1)
// Casais: responsável pela recorrente (mesmo padrão dos movimentos).
const responsibleUserId = ref('')

const memberOptions = computed(() =>
  (props.members ?? []).map((m) => ({ value: m.id, label: `${m.firstName} ${m.lastName}` }))
)
const showResponsible = computed(
  () => !!props.isCouple && (props.members ?? []).length > 0 && !isTransferMode.value
)

const errors = ref<Record<string, string>>({})

/** Dia do mês em que acontece (1-31); nos meses com menos dias, o último dia. */
const dayOfMonth = ref(1)
const dayOptions = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: tr('Dia {0}', [i + 1]) }))

const isEdit = computed(() => !!props.recurring)
const isPeriodic = computed(() => frequency.value !== RecurringFrequency.Monthly)

const monthOptions = computed(() =>
  Object.entries(MONTH_LABELS).map(([value, label]) => ({ value: Number(value), label }))
)

const categoryOptions = computed(() =>
  type.value === TransactionType.Income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
)

const destinationOptions = computed(() =>
  props.accounts.filter((a) => a.id !== accountId.value)
)

const isTransferMode = computed(() => props.isTransfer || type.value === TransactionType.Transfer)

/** Conta de uma opção dos seletores (para o logo/ícone em cada opção). */
function accountFor(id: string | number): Account | undefined {
  return props.accounts.find((a) => a.id === id)
}

// Opções para os dropdowns personalizados (BaseSelect)
const accountOptions = computed(() => props.accounts.map((a) => ({ value: a.id, label: a.name })))
const destinationAccountOptions = computed(() =>
  destinationOptions.value.map((a) => ({ value: a.id, label: a.name }))
)
const entityTypeOptions = [
  { value: TransactionEntityType.Entity as number, label: tr('Entidade') },
  { value: TransactionEntityType.Person as number, label: tr('Pessoa') }
]

watch(
  () => props.open,
  (open) => {
    if (open) {
      errors.value = {}
      if (props.recurring) {
        accountId.value = props.recurring.accountId
        type.value = props.recurring.type
        category.value = props.recurring.category
        amount.value = props.recurring.amount
        description.value = props.recurring.description ?? ''
        entityType.value = props.recurring.entityType ?? TransactionEntityType.Entity
        entityName.value = props.recurring.entityName ?? ''
        destinationAccountId.value = props.recurring.destinationAccountId ?? ''
        frequency.value = props.recurring.frequency ?? RecurringFrequency.Monthly
        spread.value = props.recurring.annualMonth == null
        referenceMonth.value =
          props.recurring.annualMonth ?? props.recurring.startMonth ?? new Date().getMonth() + 1
        dayOfMonth.value = props.recurring.dayOfMonth ?? 1
        responsibleUserId.value = props.recurring.responsibleUserId ?? props.currentUserId ?? ''
      } else {
        accountId.value = props.accounts[0]?.id ?? ''
        type.value = props.isTransfer ? TransactionType.Transfer : TransactionType.Expense
        category.value = props.isTransfer ? TransactionCategory.Transfer : TransactionCategory.OtherExpense
        amount.value = null
        description.value = ''
        entityType.value = TransactionEntityType.Entity
        entityName.value = ''
        destinationAccountId.value = ''
        frequency.value = RecurringFrequency.Monthly
        spread.value = true
        referenceMonth.value = new Date().getMonth() + 1
        dayOfMonth.value = new Date().getDate()
        responsibleUserId.value = props.currentUserId ?? ''
      }
    }
  }
)

watch(type, () => {
  if (type.value !== TransactionType.Transfer && !categoryOptions.value.includes(category.value)) {
    category.value = categoryOptions.value[0]
  }
})

function validate(): boolean {
  const e: Record<string, string> = {}
  if (!accountId.value) e.accountId = tr('Selecione uma conta')
  if (!amount.value || amount.value === 0) e.amount = tr('Indique o montante')
  if (isTransferMode.value) {
    if (!destinationAccountId.value) e.destinationAccountId = tr('Selecione a conta de destino')
    if (destinationAccountId.value === accountId.value) e.destinationAccountId = tr('A conta de destino deve ser diferente')
  }
  if (showResponsible.value && !responsibleUserId.value) {
    e.responsible = tr('Selecione o responsável')
  }
  errors.value = e
  return Object.keys(e).length === 0
}

/* ── Editar: "Aplicar a alteração a partir de…" ─────────────────────────────────────────────
 * Só aparece quando mudam valores (montante, tipo, categoria, conta, frequência, dia, responsável).
 * Mudar só o nome/entidade aplica-se a todos os meses sem perguntar. */
type ApplyChoice = 'this' | 'next' | 'all'

const today = new Date()
const thisMonth = { year: today.getFullYear(), month: today.getMonth() + 1 }
const nextMonth = addMonths(thisMonth, 1)
const applyChoice = ref<ApplyChoice>('this')

const formFinancial = computed(() => {
  const transfer = isTransferMode.value
  return {
    accountId: accountId.value,
    type: transfer ? TransactionType.Transfer : type.value,
    category: transfer ? TransactionCategory.Transfer : category.value,
    amount: Number(amount.value ?? 0),
    destinationAccountId: transfer ? destinationAccountId.value : null,
    responsibleUserId: showResponsible.value ? responsibleUserId.value : (props.recurring?.responsibleUserId ?? null),
    frequency: frequency.value,
    annualMonth: isPeriodic.value && !spread.value ? referenceMonth.value : null,
    dayOfMonth: dayOfMonth.value
  }
})

const financialChanged = computed(() => {
  const r = props.recurring
  if (!r) return false
  return recurringHasFinancialChanges(
    {
      accountId: r.accountId,
      type: r.type,
      category: r.category,
      amount: r.amount,
      destinationAccountId: r.type === TransactionType.Transfer ? r.destinationAccountId : null,
      responsibleUserId: r.responsibleUserId ?? null,
      frequency: r.frequency,
      annualMonth: r.annualMonth ?? null,
      dayOfMonth: r.dayOfMonth ?? 1
    },
    formFinancial.value
  )
})

// "Este mês" aparece SEMPRE (pedido do utilizador): se a recorrente começou este mês não há passado
// a proteger e o servidor simplesmente altera a linha (CanSplitAt falso → atualização normal).
const canApplyThis = computed(() => !!props.recurring)
const canApplyNext = computed(() => !!props.recurring && recurringCanSplitAt(props.recurring, nextMonth.year, nextMonth.month))
/** Mostrar a escolha: em edição, quando mudam valores. */
const showApplyFrom = computed(() => isEdit.value && financialChanged.value)

const monthName = (m: number) => MONTH_LABELS[m as keyof typeof MONTH_LABELS]?.toLowerCase() ?? ''

// Pré-escolha ao aparecer: SEMPRE "Este mês" (decisão do utilizador, dez/2026 — antes passava para
// "Próximo mês" quando o pagamento deste mês já tinha acontecido).
const applyFromEl = ref<HTMLElement | null>(null)

watch(showApplyFrom, async (show) => {
  if (!show || !props.recurring) return
  applyChoice.value = 'this'
  // A escolha aparece no fundo do modal (que tem scroll): desce até ela logo que aparece, para se ver
  // sem ter de rolar. O foco fica no campo onde se está a escrever.
  await nextTick()
  // Desce o corpo do modal até ao FIM (não só "até a escolha ficar visível"): em ecrãs mais baixos
  // o scrollIntoView parava a meio e só se viam as primeiras opções. Um frame depois, para o
  // fieldset já ter a altura final.
  requestAnimationFrame(() => {
    const body = applyFromEl.value?.closest('.bm-body') as HTMLElement | null
    body?.scrollTo({ top: body.scrollHeight, behavior: 'smooth' })
  })
})

function applyFromPayload(): Pick<UpdateRecurringTransactionRequest, 'applyFromYear' | 'applyFromMonth'> {
  if (!showApplyFrom.value || applyChoice.value === 'all') return {}
  const ym = applyChoice.value === 'next' ? nextMonth : thisMonth
  return { applyFromYear: ym.year, applyFromMonth: ym.month }
}

function handleSubmit() {
  if (!validate()) return
  const transfer = isTransferMode.value
  emit('submit', {
    ...applyFromPayload(),
    accountId: accountId.value,
    type: transfer ? TransactionType.Transfer : type.value,
    category: transfer ? TransactionCategory.Transfer : category.value,
    amount: Number(amount.value),
    description: description.value.trim() || undefined,
    entityType: transfer ? undefined : entityType.value,
    entityName: transfer ? undefined : (entityName.value.trim() || undefined),
    destinationAccountId: transfer ? destinationAccountId.value : undefined,
    frequency: frequency.value,
    annualMonth: isPeriodic.value && !spread.value ? referenceMonth.value : undefined,
    dayOfMonth: dayOfMonth.value,
    responsibleUserId: showResponsible.value ? responsibleUserId.value : undefined
  })
}

function handleClose() {
  if (!props.loading) emit('close')
}

const amountLabel = computed(() => {
  switch (frequency.value) {
    case RecurringFrequency.Quarterly: return tr('Montante por trimestre')
    case RecurringFrequency.SemiAnnual: return tr('Montante por semestre')
    case RecurringFrequency.Annual: return tr('Montante anual')
    default: return tr('Montante')
  }
})

const referenceMonthTooltip = computed(() => {
  switch (frequency.value) {
    case RecurringFrequency.Quarterly:
      return tr('É o primeiro mês em que o pagamento sai. Os seguintes repetem-se de 3 em 3 meses.')
    case RecurringFrequency.SemiAnnual:
      return tr('É o primeiro mês em que o pagamento sai. O outro é 6 meses depois.')
    default:
      return tr('É o mês em que o pagamento sai.')
  }
})

const frequencyHint = computed(() => {
  if (!isPeriodic.value || !amount.value) return ''
  if (spread.value) {
    const occ = recurringOccurrencesPerYear(frequency.value)
    const monthly = (Number(amount.value) * occ / 12).toFixed(2).replace('.', DECIMAL)
    return tr('≈ {0} €/mês (diluído)', [monthly])
  }
  const labels = recurringPaymentMonths(frequency.value, referenceMonth.value)
    .map((m) => shortMonthLabel(m))
    .join(', ')
  return tr('{0} € em {1}', [Number(amount.value).toFixed(2).replace('.', DECIMAL), labels])
})

const modalTitle = computed(() => {
  if (isEdit.value) {
    return isTransferMode.value ? tr('Editar transferência recorrente') : tr('Editar movimento recorrente')
  }
  return isTransferMode.value ? tr('Nova transferência recorrente') : tr('Novo movimento recorrente')
})
</script>

<template>
  <BaseModal
    v-if="open"
    :title="modalTitle"
    :close-on-backdrop="false"
    @close="handleClose"
  >
    <form id="recurring-form" class="modal-form" @submit.prevent="handleSubmit">
      <!-- Frequência -->
      <div class="form-group">
        <label>{{ tr('Frequência') }}</label>
        <div class="type-toggle type-toggle--freq">
          <button
            type="button"
            class="type-toggle-btn"
            :class="{ 'active-neutral': frequency === RecurringFrequency.Monthly }"
            @click="frequency = RecurringFrequency.Monthly"
          >
            {{ tr('Mensal') }}
          </button>
          <button
            type="button"
            class="type-toggle-btn"
            :class="{ 'active-neutral': frequency === RecurringFrequency.Quarterly }"
            @click="frequency = RecurringFrequency.Quarterly"
          >
            {{ tr('Trimestral') }}
          </button>
          <button
            type="button"
            class="type-toggle-btn"
            :class="{ 'active-neutral': frequency === RecurringFrequency.SemiAnnual }"
            @click="frequency = RecurringFrequency.SemiAnnual"
          >
            {{ tr('Semestral') }}
          </button>
          <button
            type="button"
            class="type-toggle-btn"
            :class="{ 'active-neutral': frequency === RecurringFrequency.Annual }"
            @click="frequency = RecurringFrequency.Annual"
          >
            {{ tr('Anual') }}
          </button>
        </div>
      </div>

      <!-- Dia do mês -->
      <div class="form-group">
        <label>{{ tr('Dia do mês') }}</label>
        <BaseSelect
          :model-value="dayOfMonth"
          :options="dayOptions"
          @update:model-value="(v) => (dayOfMonth = Number(v))"
        />
        <span v-if="dayOfMonth > 28" class="field-hint">
          {{ tr('Nos meses com menos dias, acontece no último dia do mês.') }}
        </span>
      </div>

      <!-- Opções de periodicidade (trimestral/semestral/anual) -->
      <template v-if="isPeriodic">
        <div class="form-group">
          <label class="checkbox-row">
            <input type="checkbox" v-model="spread" />
            <span>{{ tr('Diluir pelos 12 meses') }}</span>
          </label>
          <span class="field-hint">
            {{ tr('Distribui o montante igualmente por todos os meses no orçamento. Desmarque para o lançar apenas no mês em que sai.') }}
          </span>
        </div>

        <div v-if="!spread" class="form-group">
          <div class="label-row">
            <label>{{ tr('Mês de referência') }}</label>
            <span class="info-tip" tabindex="0" role="button" :aria-label="tr('O que é o mês de referência?')">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="16" y2="12"/><line x1="12" x2="12.01" y1="8" y2="8"/></svg>
              <span class="info-tooltip" role="tooltip">{{ referenceMonthTooltip }}</span>
            </span>
          </div>
          <BaseSelect
            :model-value="referenceMonth"
            :options="monthOptions"
            @update:model-value="(v) => (referenceMonth = Number(v))"
          />
        </div>
      </template>

      <!-- Transferência -->
      <template v-if="isTransferMode">
        <div class="form-group">
          <label>{{ tr('Conta de origem') }}</label>
          <BaseSelect
            :model-value="accountId"
            :options="accountOptions"
            :placeholder="tr('Selecione uma conta')"
            :error="!!errors.accountId"
            @update:model-value="(v) => (accountId = String(v))"
          >
            <template #icon="{ option }">
              <AccountLogo
                v-if="accountFor(option.value)"
                :name="accountFor(option.value)!.name"
                :logo-domain="accountFor(option.value)!.logoDomain"
                :type="accountFor(option.value)!.type"
              />
            </template>
          </BaseSelect>
          <span v-if="errors.accountId" class="error-text">{{ errors.accountId }}</span>
        </div>

        <div class="form-group">
          <label>{{ tr('Conta de destino') }}</label>
          <BaseSelect
            :model-value="destinationAccountId"
            :options="destinationAccountOptions"
            :placeholder="tr('Selecione uma conta')"
            :error="!!errors.destinationAccountId"
            @update:model-value="(v) => (destinationAccountId = String(v))"
          >
            <template #icon="{ option }">
              <AccountLogo
                v-if="accountFor(option.value)"
                :name="accountFor(option.value)!.name"
                :logo-domain="accountFor(option.value)!.logoDomain"
                :type="accountFor(option.value)!.type"
              />
            </template>
          </BaseSelect>
          <span v-if="errors.destinationAccountId" class="error-text">{{ errors.destinationAccountId }}</span>
        </div>

        <div class="form-group">
          <label for="rec-amount-t">{{ amountLabel }}</label>
          <div class="amount-wrap">
            <input
              id="rec-amount-t"
              v-model.number="amount"
              type="number"
              step="0.01"
              class="input amount-input"
              :class="{ 'input-error': errors.amount }"
              :placeholder="tr('0,00')"
            />
            <span class="amount-suffix">€</span>
          </div>
          <span v-if="errors.amount" class="error-text">{{ errors.amount }}</span>
          <span v-if="frequencyHint" class="hint hint--accent">{{ frequencyHint }}</span>
        </div>

        <div class="form-group">
          <label for="rec-desc-t">{{ tr('Descrição') }}</label>
          <input
            id="rec-desc-t"
            v-model="description"
            type="text"
            class="input"
            :placeholder="tr('Ex: Poupança')"
            maxlength="16"
          />
        </div>
      </template>

      <!-- Receita / Despesa -->
      <template v-else>
        <div class="form-group">
          <label>{{ tr('Conta') }}</label>
          <BaseSelect
            :model-value="accountId"
            :options="accountOptions"
            :placeholder="tr('Selecione uma conta')"
            :error="!!errors.accountId"
            @update:model-value="(v) => (accountId = String(v))"
          >
            <template #icon="{ option }">
              <AccountLogo
                v-if="accountFor(option.value)"
                :name="accountFor(option.value)!.name"
                :logo-domain="accountFor(option.value)!.logoDomain"
                :type="accountFor(option.value)!.type"
              />
            </template>
          </BaseSelect>
          <span v-if="errors.accountId" class="error-text">{{ errors.accountId }}</span>
        </div>

        <div class="form-group">
          <label>{{ tr('Tipo') }}</label>
          <div class="type-toggle">
            <button
              type="button"
              class="type-toggle-btn"
              :class="{ 'active-expense': type === TransactionType.Expense }"
              @click="type = TransactionType.Expense"
            >
              {{ tr('Despesa') }}
            </button>
            <button
              type="button"
              class="type-toggle-btn"
              :class="{ 'active-income': type === TransactionType.Income }"
              @click="type = TransactionType.Income"
            >
              {{ tr('Receita') }}
            </button>
          </div>
        </div>

        <div class="form-group">
          <label for="rec-name">{{ tr('Nome') }}</label>
          <input
            id="rec-name"
            v-model="description"
            type="text"
            class="input"
            :placeholder="tr('Ex: Netflix')"
            maxlength="16"
          />
        </div>

        <div class="form-group">
          <label for="rec-amount">{{ amountLabel }}</label>
          <div class="amount-wrap">
            <input
              id="rec-amount"
              v-model.number="amount"
              type="number"
              step="0.01"
              class="input amount-input"
              :class="{ 'input-error': errors.amount }"
              :placeholder="tr('0,00')"
            />
            <span class="amount-suffix">€</span>
          </div>
          <span v-if="errors.amount" class="error-text">{{ errors.amount }}</span>
          <span v-if="frequencyHint" class="hint hint--accent">{{ frequencyHint }}</span>
        </div>

        <div class="form-group">
          <label>{{ tr('Categoria') }}</label>
          <CategorySelect
            :model-value="category"
            :type="type === TransactionType.Income ? 'income' : 'expense'"
            @update:model-value="(v) => (category = v as TransactionCategory)"
          />
        </div>

        <div class="form-row form-row--entity">
          <div class="form-group">
            <label>{{ tr('Tipo de entidade') }}</label>
            <BaseSelect
              :model-value="entityType"
              :options="entityTypeOptions"
              @update:model-value="(v) => (entityType = Number(v) as TransactionEntityType)"
            />
          </div>
          <div class="form-group">
            <label for="rec-entity-name">
              {{ entityType === TransactionEntityType.Person ? tr('Nome da pessoa') : tr('Entidade') }}
            </label>
            <BrandAutocomplete
              v-if="entityType !== TransactionEntityType.Person"
              id="rec-entity-name"
              v-model="entityName"
              scope="all"
              :placeholder="tr('Ex: Netflix')"
              :maxlength="200"
            />
            <input
              v-else
              id="rec-entity-name"
              v-model="entityName"
              type="text"
              class="input"
              :placeholder="tr('Ex: João Silva')"
              maxlength="200"
            />
          </div>
        </div>
      </template>

      <div v-if="showResponsible" class="form-group">
        <label>{{ tr('Responsável pela recorrente') }}</label>
        <BaseSelect
          :model-value="responsibleUserId"
          :options="memberOptions"
          :placeholder="tr('Selecione o responsável')"
          :error="!!errors.responsible"
          @update:model-value="(v) => (responsibleUserId = String(v))"
        />
        <span v-if="errors.responsible" class="error-text">{{ errors.responsible }}</span>
      </div>

      <fieldset v-if="showApplyFrom" ref="applyFromEl" class="apply-from">
        <legend>{{ tr('Aplicar a alteração a partir de') }}</legend>
        <label v-if="canApplyThis" class="apply-option">
          <input v-model="applyChoice" type="radio" value="this" name="apply-from" />
          <span>{{ tr('Este mês ({0})', [monthName(thisMonth.month)]) }}</span>
        </label>
        <label v-if="canApplyNext" class="apply-option">
          <input v-model="applyChoice" type="radio" value="next" name="apply-from" />
          <span>{{ tr('Próximo mês ({0})', [monthName(nextMonth.month)]) }}</span>
        </label>
        <label class="apply-option">
          <input v-model="applyChoice" type="radio" value="all" name="apply-from" />
          <span>{{ tr('Todos os meses') }} <span class="apply-sub">{{ tr('— corrigir um erro') }}</span></span>
        </label>
        <p class="hint">
          {{ applyChoice === 'all'
            ? tr('Os meses que já passaram também mudam.')
            : tr('Os meses anteriores ficam com os valores antigos.') }}
        </p>
      </fieldset>
    </form>

    <template #footer>
      <UiButton variant="secondary" :disabled="loading" @click="handleClose">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="recurring-form" :loading="loading">
        {{ isEdit ? tr('Guardar') : tr('Criar') }}
      </UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.apply-from {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.apply-from legend {
  padding: 0 var(--space-1);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.apply-option {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text);
  cursor: pointer;
}
.apply-option input {
  accent-color: var(--color-primary);
  margin: 0;
}
.apply-sub {
  color: var(--color-text-muted);
}
.apply-from .hint {
  margin: 0;
}

.bm-body .form-row--entity {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
}
@media (max-width: 520px) {
  .bm-body .form-row--entity {
    grid-template-columns: minmax(0, 1fr);
  }
}

.bm-body .type-toggle--freq .type-toggle-btn {
  font-size: var(--text-xs);
  padding: 0 4px;
}

.bm-body .hint--accent {
  color: var(--color-primary-text);
  font-weight: var(--weight-medium);
}

/* ── Label com info (i) ── */
.label-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.label-row label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.info-tip {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--color-text-muted);
  cursor: help;
  outline: none;
  border-radius: var(--radius-full);
  transition: color var(--transition-fast);
}
.info-tip:hover,
.info-tip:focus-visible {
  color: var(--color-primary-text);
}

.info-tooltip {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  z-index: 30;
  width: max-content;
  max-width: 240px;
  padding: 10px 12px;
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  line-height: 1.45;
  white-space: normal;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateX(-50%) translateY(4px);
  transition: opacity var(--transition-fast), transform var(--transition-fast), visibility var(--transition-fast);
}
.info-tip:hover .info-tooltip,
.info-tip:focus-visible .info-tooltip {
  opacity: 1;
  visibility: visible;
  transform: translateX(-50%) translateY(0);
}
</style>
