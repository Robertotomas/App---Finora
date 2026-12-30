<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import FunnelCard from '@/components/admin/FunnelCard.vue'
import HealthCard from '@/components/admin/HealthCard.vue'
import MonthlyChart from '@/components/admin/MonthlyChart.vue'
import UsageBar from '@/components/admin/UsageBar.vue'
import PageSkeleton from '@/components/PageSkeleton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import InfoTip from '@/components/ui/InfoTip.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import { MONTH_LABELS, formatCompactCurrency, formatCurrency, formatPct } from '@/components/charts/chartTheme'
import { adminApi, adminUnlocked, apiErrorMessage, type AdminRevenue, type AdminStats } from '@/api/admin'
import { refreshHealth } from '@/api/adminHealth'

const stats = ref<AdminStats | null>(null)
const error = ref('')
/** undefined = a carregar; null = Stripe não configurado */
const revenue = ref<AdminRevenue | null | undefined>(undefined)
const revenueFailed = ref(false)

async function loadStats() {
  error.value = ''
  try {
    stats.value = await adminApi.getStats()
  } catch (e) {
    error.value = apiErrorMessage(e, tr('Não foi possível carregar os números.'))
  }
}
async function loadRevenue() {
  revenueFailed.value = false
  try {
    revenue.value = (await adminApi.getRevenue()) || null
  } catch {
    revenueFailed.value = true
  }
}
function load() {
  loadStats()
  refreshHealth()
  loadRevenue() // à parte: o Stripe pode demorar ou falhar sem estragar o resto
}
onMounted(load)
watch(adminUnlocked, (v) => { if (v) load() })

const int = (n: number) => Math.round(n).toLocaleString(LOCALE)
const share = (n: number, total: number) => formatPct(total ? (n / total) * 100 : 0, 0)
const moneyShort = (cents: number) => formatCompactCurrency(cents / 100, revenue.value?.currency)
const money = (cents: number) => formatCurrency(cents / 100, revenue.value?.currency)
function size(bytes: number) {
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} ${units[i]}`
}
/** "2026-12" → "Dez"; janeiro e o 1.º mês levam o ano. */
const monthLabels = (months: { month: string }[]) =>
  months.map(({ month }, i) => {
    const [y, m] = month.split('-')
    const name = MONTH_LABELS[Number(m) - 1]
    return i === 0 || m === '01' ? `${name} ${y}` : name
  })

const inactive = computed(() => (stats.value ? stats.value.users.total - stats.value.users.active : 0))
const cards = computed(() => {
  if (!stats.value) return []
  const { users } = stats.value
  return [
    { label: tr('Utilizadores'), value: int(users.total), note: tr('+{0} este mês', [int(users.newThisMonth)]) },
    {
      label: tr('Ativos##utilizadores'), value: int(users.active), note: tr('{0} do total', [share(users.active, users.total)]),
      tip: tr('Usaram a app nos últimos 30 dias.'),
    },
    {
      label: tr('Inativos##utilizadores'), value: int(inactive.value), note: tr('{0} do total', [share(inactive.value, users.total)]),
      tip: tr('Não usam a app há mais de 30 dias. Inclui {0} que nunca confirmaram o email.', [int(users.unconfirmed)]),
    },
  ]
})
const plans = computed(() => {
  if (!stats.value) return []
  const { free, pro, couple } = stats.value.plans
  const total = free + pro + couple
  return [['Free', free], ['Pro', pro], ['Couple', couple]].map(([name, n]) => ({
    name: name as string,
    value: `${int(n as number)} · ${share(n as number, total)}`,
    ratio: total ? (n as number) / total : 0,
  }))
})
const net = computed(() => revenue.value?.months.map((m) => m.grossCents - m.refundedCents - m.feeCents) ?? [])
</script>

<template>
  <PageHeader :title="tr('Dashboard')" />

  <UiCard v-if="error">
    <EmptyState :title="error"><UiButton variant="secondary" @click="load">{{ tr('Tentar novamente') }}</UiButton></EmptyState>
  </UiCard>
  <PageSkeleton v-else-if="!stats" variant="cards" :toolbar="false" />
  <div v-else class="ui-stack">
    <div class="kpis">
      <div v-for="c in cards" :key="c.label" class="kpi">
        <span class="kpi-label">{{ c.label }}<InfoTip v-if="c.tip" :text="c.tip" placement="bottom-end" /></span>
        <span class="kpi-value">{{ c.value }}</span>
        <span class="kpi-note">{{ c.note }}</span>
      </div>
      <RouterLink :to="{ name: 'admin-feedback' }" class="kpi kpi--link">
        <span class="kpi-label">{{ tr('Feedback por responder') }}</span>
        <span class="kpi-value">{{ int(stats.openFeedback) }}</span>
        <span class="kpi-note">{{ tr('Ver pedidos') }}</span>
      </RouterLink>
    </div>

    <div class="ui-grid-2">
      <HealthCard />
      <!-- Durante uma publicação, a API antiga ainda não envia o percurso -->
      <FunnelCard v-if="stats.funnel" :funnel="stats.funnel" />
    </div>

    <div class="ui-grid-2">
      <UiCard :title="tr('Total de utilizadores')" :subtitle="tr('No fim de cada mês')">
        <MonthlyChart
          kind="line" integer :format="int" :labels="monthLabels(stats.months)"
          :series="[{ label: tr('Utilizadores'), data: stats.months.map((m) => m.totalUsers) }]"
        />
      </UiCard>
      <UiCard :title="tr('Novos e ativos')" :subtitle="tr('Quem se registou e quem usou a app em cada mês')">
        <MonthlyChart
          kind="bar" integer :format="int" :labels="monthLabels(stats.months)"
          :series="[
            { label: tr('Ativos##utilizadores'), data: stats.months.map((m) => m.activeUsers) },
            { label: tr('Novos'), data: stats.months.map((m) => m.newUsers) },
          ]"
        />
      </UiCard>
    </div>

    <UiCard :title="tr('Receita do Stripe')" :subtitle="tr('Recebido em cada mês, já sem reembolsos nem comissões')">
      <template v-if="revenue?.testMode" #actions><span class="ui-badge ui-badge--warning">{{ tr('Modo de teste') }}</span></template>
      <div v-if="revenueFailed" class="revenue-failed">
        <span>{{ tr('Não foi possível ler os dados do Stripe.') }}</span>
        <UiButton variant="secondary" size="sm" @click="loadRevenue">{{ tr('Tentar novamente') }}</UiButton>
      </div>
      <UiSkeleton v-else-if="revenue === undefined" height="300px" />
      <EmptyState v-else-if="!revenue" compact :title="tr('O Stripe não está configurado')" />
      <template v-else>
        <div class="figures">
          <div>
            <span class="kpi-label">{{ tr('Receita mensal recorrente') }}<InfoTip :text="tr('O que as subscrições ativas rendem por mês, antes de descontos. As anuais contam 1/12; as que já foram canceladas não contam.')" /></span>
            <span class="figure">{{ money(revenue.monthlyRecurringCents) }}</span>
          </div>
          <div><span class="kpi-label">{{ tr('Recebido este mês') }}</span><span class="figure">{{ money(net[net.length - 1] ?? 0) }}</span></div>
          <div><span class="kpi-label">{{ tr('Recebido em 12 meses') }}</span><span class="figure">{{ money(net.reduce((a, b) => a + b, 0)) }}</span></div>
          <div><span class="kpi-label">{{ tr('Subscrições pagas') }}</span><span class="figure">{{ int(revenue.payingCustomers) }}</span></div>
        </div>
        <MonthlyChart kind="bar" :format="money" :axis-format="moneyShort" :labels="monthLabels(revenue.months)" :series="[{ label: tr('Recebido'), data: net }]" />
      </template>
    </UiCard>

    <div class="ui-grid-2">
      <UiCard :title="tr('Planos')" :subtitle="tr('Agregados em cada plano')">
        <div class="bars"><UsageBar v-for="p in plans" :key="p.name" :label="p.name" :value="p.value" :ratio="p.ratio" /></div>
      </UiCard>
      <UiCard :title="tr('Base de dados')" :subtitle="tr('Espaço usado no Supabase')">
        <div class="bars">
          <UsageBar
            warn :label="tr('Dados')" :ratio="stats.database.sizeBytes / stats.database.sizeLimitBytes"
            :value="tr('{0} de {1}', [size(stats.database.sizeBytes), size(stats.database.sizeLimitBytes)])"
          />
          <UsageBar
            warn :label="tr('Ficheiros')" :ratio="stats.database.filesBytes / stats.database.filesLimitBytes"
            :value="tr('{0} de {1}', [size(stats.database.filesBytes), size(stats.database.filesLimitBytes)])"
          />
          <UsageBar
            warn :label="tr('Ligações abertas')" :ratio="stats.database.connections / stats.database.maxConnections"
            :value="tr('{0} de {1}', [int(stats.database.connections), int(stats.database.maxConnections)])"
          />
        </div>
        <h3 class="ui-label tables-title">{{ tr('Maiores tabelas') }}</h3>
        <ul class="tables">
          <li v-for="t in stats.database.tables" :key="t.name"><span>{{ t.name }}</span><span>{{ size(t.bytes) }}</span></li>
        </ul>
      </UiCard>
    </div>
  </div>
</template>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-5);
}
.kpi {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  text-decoration: none;
}
.kpi--link {
  transition: background var(--transition-fast);
}
.kpi--link:hover {
  background: var(--color-surface-hover);
}
.kpi--link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.kpi-label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.kpi-value {
  font-size: var(--text-3xl);
  font-weight: var(--weight-bold);
  line-height: 1.15;
  color: var(--color-text-strong);
}
.kpi-note {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.figures {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-8);
  margin-bottom: var(--space-5);
}
.figure {
  display: block;
  margin-top: 2px;
  font-size: var(--text-xl);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.revenue-failed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-sm);
}
.bars {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.tables-title {
  margin: var(--space-5) 0 var(--space-2);
}
.tables {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--text-sm);
}
.tables li {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 6px 0;
  color: var(--color-text-secondary);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 1024px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 480px) {
  .kpis {
    gap: var(--space-3);
  }
  .kpi {
    padding: var(--space-4);
  }
}
@media (max-width: 768px) {
  /* A dica ocupa a largura do cartão: ao lado do (i) saía do ecrã */
  .kpi-label {
    position: relative;
  }
  .kpi-label :deep(.info-tip) {
    position: static;
  }
  .kpi-label :deep(.info-tip-box) {
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    width: auto;
    transform: none;
  }
}
</style>
