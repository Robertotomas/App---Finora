<script setup lang="ts">
/**
 * Calendário: receitas, pagamentos, objetivos, investimentos, lembretes e datas fiscais num só mês, com o saldo
 * previsto de hoje em diante. As regras (eventos e saldo) estão em `utils/calendarEvents.ts`.
 */
import { LOCALE, tr } from '@/i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { investmentsApi } from '@/api/investments'
import { objectivesApi } from '@/api/objectives'
import { remindersApi } from '@/api/reminders'
import { taxDatesApi } from '@/api/taxDates'
import { transactionsApi } from '@/api/transactions'
import BaseModal from '@/components/BaseModal.vue'
import CalendarAddMenu, { type CalendarAddKind } from '@/components/calendar/CalendarAddMenu.vue'
import CalendarDayEvents from '@/components/calendar/CalendarDayEvents.vue'
import CalendarFilters from '@/components/calendar/CalendarFilters.vue'
import CalendarGrid from '@/components/calendar/CalendarGrid.vue'
import ReminderFormModal from '@/components/calendar/ReminderFormModal.vue'
import UsefulDatesModal from '@/components/calendar/UsefulDatesModal.vue'
import type { CalendarFilter } from '@/components/calendar/calendarKinds'
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal.vue'
import MonthYearNavigator from '@/components/MonthYearNavigator.vue'
import PlanUpsellModal from '@/components/PlanUpsellModal.vue'
import TransactionFormModal from '@/components/TransactionFormModal.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import { useCalendarPrefs } from '@/composables/useCalendarPrefs'
import { useToast } from '@/composables/useToast'
import { useAccountsStore } from '@/stores/accounts'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/stores/household'
import { useInvestmentsStore } from '@/stores/investments'
import { useNotificationStore } from '@/stores/notifications'
import { useRecurringTransactionsStore } from '@/stores/recurringTransactions'
import { useSubscriptionStore } from '@/stores/subscription'
import { useTransactionsStore } from '@/stores/transactions'
import type { EarningsEvent } from '@/types/investment'
import type { SavingsObjectiveActive } from '@/types/objective'
import type { Reminder, SaveReminderRequest } from '@/types/reminder'
import type { TaxDate } from '@/types/taxDate'
import { TransactionType, type CreateTransactionRequest, type Transaction } from '@/types/transaction'
import { TAX_KIND, buildEvents, monthGrid, projectBalances, toIso, type CalendarEvent } from '@/utils/calendarEvents'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const accountsStore = useAccountsStore()
const authStore = useAuthStore()
const householdStore = useHouseholdStore()
const investmentsStore = useInvestmentsStore()
const notificationStore = useNotificationStore()
const recurringStore = useRecurringTransactionsStore()
const subscriptionStore = useSubscriptionStore()
const transactionsStore = useTransactionsStore()

/* ── Mês à vista e dia escolhido ── */
const now = new Date()
const today = toIso(now)
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const years = Array.from({ length: 8 }, (_, i) => now.getFullYear() - 5 + i)
const days = computed(() => monthGrid(year.value, month.value))
const selectedDay = ref<string>(today)
const dayModalOpen = ref(false)

const mobileMq = window.matchMedia('(max-width: 768px)')
const isMobile = ref(mobileMq.matches)
const onMqChange = (e: MediaQueryListEvent) => { isMobile.value = e.matches }

function showMonthOf(day: string) {
  year.value = Number(day.slice(0, 4))
  month.value = Number(day.slice(5, 7))
}
/** O "Hoje" só faz falta quando se está noutro mês (ou, no telemóvel, noutro dia). */
const onToday = computed(() =>
  isMobile.value ? selectedDay.value === today : today.startsWith(`${year.value}-${String(month.value).padStart(2, '0')}`),
)
function goToday() {
  showMonthOf(today)
  selectedDay.value = today
}
function selectDay(day: string) {
  selectedDay.value = day
  if (!isMobile.value) dayModalOpen.value = true
}
/** Ao mudar de mês, o dia escolhido (telemóvel) passa para esse mês. */
watch([year, month], () => {
  const first = `${year.value}-${String(month.value).padStart(2, '0')}-01`
  if (selectedDay.value.slice(0, 7) !== first.slice(0, 7)) selectedDay.value = first.slice(0, 7) === today.slice(0, 7) ? today : first
})

/* ── Filtros, cores e datas úteis ── */
const calendar = useCalendarPrefs(authStore.user?.id ?? '')
const { prefs } = calendar
// No telemóvel o painel começa sempre recolhido (e abri-lo não muda a escolha do computador).
const panelOpen = ref(prefs.value.panel && !isMobile.value)
const usefulOpen = ref(false)

function togglePanel() {
  panelOpen.value = !panelOpen.value
  if (!isMobile.value) calendar.update({ panel: panelOpen.value })
}
function openUpsell() {
  usefulOpen.value = false
  upsellText.value = tr('Os objetivos, os investimentos e o saldo previsto fazem parte dos planos Pro e Couple.')
}

const locked = computed<CalendarFilter[]>(() => [
  ...(subscriptionStore.canAccessObjectives ? [] : ['goal' as const]),
  ...(subscriptionStore.canAccessInvestments ? [] : ['investment' as const, 'earnings' as const]),
  ...(subscriptionStore.isFree ? ['balance' as const] : []),
])
const isShown = (f: CalendarFilter) => calendar.filters.value.includes(f) && !prefs.value.hidden.includes(f) && !locked.value.includes(f)

/* ── Dados ── */
const ready = ref(false)
const monthTransactions = ref<Transaction[]>([])
/** Movimentos com data depois de hoje: já estão no saldo das contas (ver `projectBalances`). */
const futureTransactions = ref<Transaction[]>([])
const objectives = ref<SavingsObjectiveActive[]>([])
const reminders = ref<Reminder[]>([])
const earnings = ref<EarningsEvent[]>([])
const taxDates = ref<TaxDate[]>([])
/** Só se mostra o saldo previsto com contas, recorrentes e movimentos futuros todos carregados. */
const balanceReady = ref(false)

const loadFailed = () => toast.error(tr('Não foi possível carregar os dados'))

let monthSeq = 0
async function loadMonth(): Promise<void> {
  const seq = ++monthSeq
  const range = days.value
  const { data } = await transactionsApi.getAll({ from: range[0], to: range[range.length - 1] })
  if (seq === monthSeq) monthTransactions.value = data
}

async function loadBalanceSources(): Promise<void> {
  balanceReady.value = false
  const tomorrow = toIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const [, , future] = await Promise.all([
    accountsStore.fetchAccounts(),
    recurringStore.fetchRecurring(),
    transactionsApi.getAll({ from: tomorrow }),
  ])
  futureTransactions.value = future.data
  balanceReady.value = true
}

async function loadReminders(): Promise<void> {
  reminders.value = (await remindersApi.getAll()).data
}

async function loadTaxDates(): Promise<void> {
  taxDates.value = (await taxDatesApi.getAll()).data
}

/** Impostos de um calendário ("Impostos em Portugal"), para o menu de cada linha. */
function taxesOf(filter: CalendarFilter): { name: string; shown: boolean }[] {
  if (filter === 'balance') return []
  const names = new Set(taxDates.value.filter((t) => TAX_KIND[t.calendar] === filter).map((t) => t.tax))
  return [...names].sort().map((name) => ({ name, shown: calendar.isTaxShown(filter, name) }))
}

async function loadPaid(): Promise<void> {
  await subscriptionStore.fetchSubscription().catch(() => {})
  // Vem de um serviço externo e pode demorar ou falhar: não atrasa a página nem mostra erro.
  if (subscriptionStore.canAccessInvestments) {
    investmentsApi.earnings().then(({ data }) => { earnings.value = data }).catch(() => {})
  }
  await Promise.all([
    subscriptionStore.canAccessObjectives
      ? objectivesApi.getOverview().then(({ data }) => { objectives.value = data.activeObjectives })
      : null,
    ...(subscriptionStore.canAccessInvestments ? [investmentsStore.fetchDeposits(), investmentsStore.fetchDividends()] : []),
  ])
}

watch(days, () => { loadMonth().catch(loadFailed) })

const events = computed(() => {
  const all = buildEvents({
    transactions: monthTransactions.value,
    recurring: recurringStore.recurring,
    objectives: objectives.value,
    deposits: investmentsStore.deposits,
    dividends: investmentsStore.dividends,
    earnings: earnings.value,
    taxDates: taxDates.value,
    reminders: reminders.value,
  }, days.value)
  const shown = new Map<string, CalendarEvent[]>()
  for (const [day, list] of all) {
    const visible = list.filter((e) => isShown(e.kind) && (!e.tax || calendar.isTaxShown(e.kind, e.tax)))
    if (visible.length) shown.set(day, visible)
  }
  return shown
})

const balances = computed(() =>
  isShown('balance') && balanceReady.value && accountsStore.activeAccounts.length
    ? projectBalances({
        today,
        until: days.value[days.value.length - 1],
        accounts: accountsStore.activeAccounts,
        futureTransactions: futureTransactions.value,
        recurring: recurringStore.recurring,
      })
    : new Map<string, number>(),
)

const selectedEvents = computed(() => events.value.get(selectedDay.value) ?? [])
const selectedTitle = computed(() => {
  const text = new Date(`${selectedDay.value}T00:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })
  return text.charAt(0).toUpperCase() + text.slice(1)
})

/* ── Adicionar / editar ── */
const saving = ref(false)
const addDate = ref(today)
const transactionOpen = ref(false)
const reminderOpen = ref(false)
const reminderToEdit = ref<Reminder | null>(null)
const reminderToDelete = ref<Reminder | null>(null)
const upsellText = ref('')

const usableAccounts = computed(() => accountsStore.activeAccounts.filter((a) => a.isActiveForPlan !== false))

function add(kind: CalendarAddKind, date: string) {
  dayModalOpen.value = false
  addDate.value = date
  if (kind === 'recurring') {
    if (subscriptionStore.canAccessRecurring) router.push('/transactions?tab=recurring&action=new')
    else upsellText.value = tr('Os movimentos recorrentes fazem parte dos planos Pro e Couple.')
  }
  else if (kind === 'transaction') transactionOpen.value = true
  else {
    reminderToEdit.value = null
    reminderOpen.value = true
  }
}

async function saveTransaction(payload: CreateTransactionRequest) {
  saving.value = true
  try {
    await transactionsStore.createTransaction(payload)
    transactionOpen.value = false
    toast.success(tr('Movimento adicionado'))
    await Promise.all([loadMonth(), loadBalanceSources()]).catch(loadFailed)
  } catch (e: unknown) {
    const data = (e as { response?: { data?: { code?: string; message?: string } } }).response?.data
    if (data?.code === 'PLAN_LIMIT') {
      transactionOpen.value = false
      upsellText.value = payload.type === TransactionType.Income
        ? tr('Atingiu o limite de receitas do plano Free: só pode registar 1 receita por mês.')
        : tr('Atingiu o limite de despesas do plano Free: só pode registar 5 despesas por mês.')
    } else toast.error(data?.message ?? tr('Ocorreu um erro. Tente novamente.'))
  } finally {
    saving.value = false
  }
}

function editReminder(r: Reminder) {
  dayModalOpen.value = false
  reminderToEdit.value = r
  reminderOpen.value = true
}
function askDeleteReminder(r: Reminder) {
  dayModalOpen.value = false
  reminderToDelete.value = r
}

/** Grava e volta a ler a lista. Devolve false se falhou (a janela fica aberta). */
async function saveReminders(action: () => Promise<unknown>, done: string): Promise<boolean> {
  saving.value = true
  try {
    await action()
    toast.success(done)
    await loadReminders().catch(loadFailed)
    return true
  } catch (e: unknown) {
    toast.error((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? tr('Ocorreu um erro. Tente novamente.'))
    return false
  } finally {
    saving.value = false
  }
}
async function submitReminder(payload: SaveReminderRequest) {
  const id = reminderToEdit.value?.id
  const ok = await saveReminders(
    () => (id ? remindersApi.update(id, payload) : remindersApi.create(payload)),
    id ? tr('Lembrete atualizado') : tr('Lembrete adicionado'),
  )
  if (!ok) return
  reminderOpen.value = false
  notificationStore.fetchUnreadCount() // pode já haver um aviso no sino
}
async function deleteReminder() {
  const id = reminderToDelete.value?.id
  if (id && (await saveReminders(() => remindersApi.delete(id), tr('Lembrete eliminado')))) reminderToDelete.value = null
}

/* ── Ligações: ?date=yyyy-MM-dd (aviso no sino) e ?action=new ("+" do topo) ── */
function applyQuery() {
  const { date, action } = route.query
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))) {
    showMonthOf(date)
    selectDay(date)
  }
  if (action === 'new') add('reminder', today)
  if (date || action) router.replace({ query: { ...route.query, date: undefined, action: undefined } })
}
watch(() => [route.query.date, route.query.action], () => { if (ready.value && route.name === 'calendario') applyQuery() })

onMounted(async () => {
  mobileMq.addEventListener('change', onMqChange)
  const results = await Promise.allSettled([
    loadMonth(),
    loadBalanceSources(),
    loadReminders(),
    loadTaxDates(),
    loadPaid(),
    householdStore.fetchHousehold().then(() => (householdStore.isCouple ? householdStore.fetchMembers() : undefined)),
  ])
  if (results.some((r) => r.status === 'rejected')) loadFailed()
  ready.value = true
  applyQuery()
})
onUnmounted(() => mobileMq.removeEventListener('change', onMqChange))
</script>

<template>
  <div class="ui-stack" :style="calendar.cssVars.value">
    <PageHeader :title="tr('Calendário')">
      <template #actions>
        <CalendarAddMenu :recurring-locked="!subscriptionStore.canAccessRecurring" @choose="(kind) => add(kind, today)" />
      </template>
    </PageHeader>

    <div class="toolbar">
      <MonthYearNavigator v-model:month="month" v-model:year="year" :years="years" />
      <UiButton v-if="!onToday" variant="secondary" @click="goToday">{{ tr('Hoje') }}</UiButton>
      <UiButton variant="secondary" class="toolbar-end" :aria-expanded="panelOpen" @click="togglePanel">{{ tr('Filtros') }}</UiButton>
    </div>

    <div v-if="!ready" role="status" :aria-label="tr('A carregar')">
      <UiSkeleton height="620px" radius="var(--radius-lg)" />
    </div>
    <div v-else class="layout" :class="{ 'layout--panel': panelOpen }">
      <CalendarFilters
        v-if="panelOpen"
        class="layout-panel"
        :filters="calendar.filters.value"
        :hidden="prefs.hidden"
        :locked="locked"
        :color-of="calendar.colorOf"
        :taxes-of="taxesOf"
        @tax="calendar.toggleTax"
        @toggle="calendar.toggle"
        @only="calendar.showOnly"
        @all="calendar.showAll"
        @color="calendar.setColor"
        @remove="calendar.toggleAdded"
        @add="usefulOpen = true"
        @upsell="openUpsell"
      />
      <CalendarGrid
        :days="days"
        :month="month"
        :today="today"
        :selected="isMobile ? selectedDay : null"
        :events="events"
        :balances="balances"
        @select="selectDay"
      />
      <section v-if="isMobile" class="day-panel" aria-live="polite">
        <h2 class="day-title">{{ selectedTitle }}</h2>
        <CalendarDayEvents
          :events="selectedEvents"
          :balance="balances.get(selectedDay)"
          @edit="editReminder"
          @remove="askDeleteReminder"
        />
        <div class="day-actions">
          <UiButton variant="secondary" size="sm" @click="add('transaction', selectedDay)">{{ tr('Adicionar movimento') }}</UiButton>
          <UiButton variant="secondary" size="sm" @click="add('reminder', selectedDay)">{{ tr('Adicionar lembrete') }}</UiButton>
        </div>
      </section>
    </div>

    <BaseModal v-if="dayModalOpen && !isMobile" :title="selectedTitle" @close="dayModalOpen = false">
      <CalendarDayEvents
        :events="selectedEvents"
        :balance="balances.get(selectedDay)"
        @edit="editReminder"
        @remove="askDeleteReminder"
      />
      <template #footer>
        <UiButton variant="secondary" @click="add('transaction', selectedDay)">{{ tr('Adicionar movimento') }}</UiButton>
        <UiButton @click="add('reminder', selectedDay)">{{ tr('Adicionar lembrete') }}</UiButton>
      </template>
    </BaseModal>

    <TransactionFormModal
      :open="transactionOpen"
      :accounts="usableAccounts"
      :members="householdStore.members"
      :is-couple="householdStore.isCouple"
      :current-user-id="authStore.user?.id ?? ''"
      :loading="saving"
      :initial-date="addDate"
      @close="transactionOpen = false"
      @submit="saveTransaction"
    />
    <ReminderFormModal
      :open="reminderOpen"
      :reminder="reminderToEdit"
      :default-date="addDate"
      :loading="saving"
      @close="reminderOpen = false"
      @submit="submitReminder"
    />
    <ConfirmDeleteModal
      :open="!!reminderToDelete"
      :title="tr('Eliminar lembrete')"
      :message="tr('Tem a certeza que deseja eliminar «{0}»? Se o lembrete se repete, desaparece de todas as datas.', [reminderToDelete?.title ?? ''])"
      :loading="saving"
      @close="reminderToDelete = null"
      @confirm="deleteReminder"
    />
    <UsefulDatesModal
      v-if="usefulOpen"
      :added="prefs.added"
      :locked="locked"
      @close="usefulOpen = false"
      @toggle="calendar.toggleAdded"
      @upsell="openUpsell"
    />
    <PlanUpsellModal
      :open="!!upsellText"
      :description="upsellText"
      :features="[
        tr('Saldo previsto para cada dia'),
        tr('Objetivos e investimentos no calendário'),
        tr('Receitas e despesas recorrentes'),
      ]"
      @close="upsellText = ''"
    />
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
.toolbar-end {
  margin-left: auto;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-6);
  align-items: start;
}
.layout--panel {
  grid-template-columns: minmax(0, 1fr) 230px;
}
.layout--panel .layout-panel {
  grid-column: 2;
  grid-row: 1;
}
.day-title {
  margin: 0 0 var(--space-2);
  color: var(--color-text-strong);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
}
.day-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-4);
}

@media (max-width: 1024px) {
  .layout--panel {
    grid-template-columns: minmax(0, 1fr);
  }
  .layout--panel .layout-panel {
    grid-column: 1;
    flex-flow: row wrap;
    gap: var(--space-4) var(--space-10);
  }
}
@media (max-width: 480px) {
  /* Mês, "Hoje" e "Filtros" numa só linha */
  .toolbar :deep(.nav-center) {
    min-width: 0;
  }
  .toolbar :deep(.ui-btn) {
    padding: 0 10px;
  }
}
</style>
