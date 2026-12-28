<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
/**
 * Detalhe (só leitura) de uma linha de "Últimos movimentos" do Início: movimento real ou depósito
 * na corretora. Para editar/eliminar continua a ser na página de Movimentos.
 */
import { computed } from 'vue'
import BaseModal from './BaseModal.vue'
import AccountLogo from './AccountLogo.vue'
import CategoryCell from './transactions/CategoryCell.vue'
import UiButton from './ui/UiButton.vue'
import { PT_GROUPING } from '@/utils/numberFormat'
import type { ListRow } from '@/utils/depositRows'
import type { Account } from '@/types/account'
import type { HouseholdMember } from '@/types/household'
import type { InvestmentDepositItem } from '@/types/investment'
import {
  TransactionEntityType,
  TransactionType,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  type Transaction
} from '@/types/transaction'

const props = defineProps<{
  row: ListRow<Transaction, InvestmentDepositItem> | null
  accounts: Account[]
  members: HouseholdMember[]
  isCouple: boolean
  currency: string
  hideValues?: boolean
}>()

const emit = defineEmits<{ close: []; 'see-all': [] }>()

const tx = computed(() => (props.row?.kind === 'tx' ? props.row.tx : null))
const dep = computed(() => (props.row?.kind === 'deposit' ? props.row.dep : null))

const title = computed(() =>
  tx.value ? tx.value.description || TRANSACTION_CATEGORY_LABELS[tx.value.category] || tr('Movimento') : tr('Depósito na corretora')
)

const typeLabel = computed(() => (tx.value ? TRANSACTION_TYPE_LABELS[tx.value.type] : tr('Investimento')))
const typeBadge = computed(() => {
  if (!tx.value) return 'ui-badge--warning'
  if (tx.value.type === TransactionType.Income) return 'ui-badge--success'
  return tx.value.type === TransactionType.Expense ? 'ui-badge--danger' : 'ui-badge--info'
})

const amount = computed(() => {
  if (props.hideValues) return '••••• €'
  const value = tx.value?.amount ?? dep.value?.amount ?? 0
  const text = new Intl.NumberFormat(LOCALE, { ...PT_GROUPING, style: 'currency', currency: props.currency || 'EUR' }).format(value)
  if (tx.value?.type === TransactionType.Income) return `+${text}`
  return tx.value?.type === TransactionType.Expense ? `−${text}` : text
})

const date = computed(() =>
  props.row
    ? new Date(props.row.date + 'T00:00:00').toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : ''
)

const findAccount = (id?: string | null) => props.accounts.find((a) => a.id === id)
const account = computed(() => findAccount(tx.value?.accountId ?? dep.value?.accountId))
const destination = computed(() => findAccount(tx.value?.destinationAccountId))
const isTransfer = computed(() => tx.value?.type === TransactionType.Transfer)

/** Responsável = quem tem maior peso (movimentos antigos ainda podem ter repartição por %). */
const responsible = computed(() => {
  if (!props.isCouple || !tx.value || isTransfer.value) return ''
  const top = [...tx.value.splits].sort((a, b) => b.percentage - a.percentage)[0]
  const m = props.members.find((x) => x.id === top?.userId)
  return m ? `${m.firstName} ${m.lastName}`.trim() : ''
})
</script>

<template>
  <BaseModal v-if="row" :title="title" size="sm" @close="emit('close')">
    <div class="summary">
      <span class="summary-amount" :class="{ 'summary-amount--income': tx?.type === TransactionType.Income }">{{ amount }}</span>
      <span class="ui-badge" :class="typeBadge">{{ typeLabel }}</span>
    </div>

    <dl class="details">
      <div class="detail">
        <dt>{{ tr('Data') }}</dt>
        <dd class="detail-date">{{ date }}</dd>
      </div>
      <div v-if="tx && !isTransfer" class="detail">
        <dt>{{ tr('Categoria') }}</dt>
        <dd><CategoryCell :category="tx.category" /></dd>
      </div>
      <div v-if="tx?.entityName" class="detail">
        <dt>{{ tx.entityType === TransactionEntityType.Person ? tr('Pessoa') : tr('Entidade') }}</dt>
        <dd>{{ tx.entityName }}</dd>
      </div>
      <div v-if="account" class="detail">
        <dt>{{ isTransfer ? tr('Conta de origem') : tr('Conta') }}</dt>
        <dd><AccountLogo :name="account.name" :logo-domain="account.logoDomain" :type="account.type" />{{ account.name }}</dd>
      </div>
      <div v-if="destination" class="detail">
        <dt>{{ tr('Conta de destino') }}</dt>
        <dd><AccountLogo :name="destination.name" :logo-domain="destination.logoDomain" :type="destination.type" />{{ destination.name }}</dd>
      </div>
      <div v-if="responsible" class="detail">
        <dt>{{ tr('Responsável') }}</dt>
        <dd>{{ responsible }}</dd>
      </div>
    </dl>

    <p v-if="dep" class="note">{{ tr('Dinheiro enviado para a corretora. Não conta como despesa.') }}</p>

    <template #footer>
      <UiButton variant="secondary" @click="emit('see-all')">{{ dep ? tr('Ver depósitos') : tr('Ver movimentos') }}</UiButton>
      <UiButton @click="emit('close')">{{ tr('Fechar') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}
.summary-amount {
  font-size: var(--text-2xl);
  font-weight: var(--weight-bold);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
}
.summary-amount--income {
  color: var(--color-income);
}
.details {
  margin: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.detail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 44px;
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
}
.detail + .detail {
  border-top: 1px solid var(--color-border-subtle);
}
.detail dt {
  flex-shrink: 0;
  color: var(--color-text-muted);
}
.detail dd {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  min-width: 0;
  text-align: right;
  overflow-wrap: anywhere;
  color: var(--color-text-strong);
}
.detail-date::first-letter {
  text-transform: uppercase;
}
.note {
  margin: var(--space-3) 0 0;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
</style>
