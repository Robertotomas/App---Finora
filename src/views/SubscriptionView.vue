<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
import { PT_GROUPING } from '@/utils/numberFormat'
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useSubscriptionStore } from '@/stores/subscription'
import type { BillingInterval, PaidPlan, SubscriptionPlan, WithdrawalOffer } from '@/types/subscription'
import { coupleInvitationsApi } from '@/api/coupleInvitations'
import { useAuthStore } from '@/stores/auth'
import { userFromProfileResponse } from '@/types/auth'
import { useHouseholdStore } from '@/stores/household'
import { useNotificationStore } from '@/stores/notifications'
import UiButton from '@/components/ui/UiButton.vue'
import BaseModal from '@/components/BaseModal.vue'
import { subscriptionApi } from '@/api/subscription'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const router = useRouter()
const subscriptionStore = useSubscriptionStore()
const authStore = useAuthStore()
const householdStore = useHouseholdStore()
const notificationStore = useNotificationStore()
const toast = useToast()

const intervalOptions: { value: BillingInterval; label: string }[] = [
  { value: 'monthly', label: tr('Mensal') },
  { value: 'annual', label: tr('Anual') },
]

const interval = ref<BillingInterval>('monthly')
const redirecting = ref<SubscriptionPlan | null>(null)
const portalLoading = ref(false)
const checkoutNotice = ref('')
const checkoutNoticeKind = ref<'info' | 'error'>('info')

const coupleInviteOpen = ref(false)
const coupleInviteEmail = ref('')
const coupleInviteError = ref('')
const coupleInviteLoading = ref(false)

const partnerOtp = ref('')
const partnerMigratePersonalData = ref(true)
const partnerOtpError = ref('')
const partnerOtpLoading = ref(false)

interface PlanCard {
  plan: SubscriptionPlan
  title: string
  subtitle: string
  preamble?: string
  features: string[]
  highlight?: boolean
}

// Fallback prices (cents) used until /plans loads — kept in sync with server defaults.
const FALLBACK_PRICES: Record<PaidPlan, { monthly: number; annual: number }> = {
  Pro: { monthly: 799, annual: 7990 },
  Couple: { monthly: 1299, annual: 12990 },
}

const planCards: PlanCard[] = [
  {
    plan: 'Free',
    title: 'Free',
    subtitle: tr('Para começar'),
    features: [
      tr('1 conta'),
      tr('1 receita por mês'),
      tr('5 despesas por mês'),
      tr('Transferências ilimitadas'),
      tr('Dashboard com histórico até 6 meses'),
      tr('Plano mensal e orçamento'),
    ],
  },
  {
    plan: 'Pro',
    title: 'Pro',
    subtitle: tr('Gestão individual completa'),
    preamble: tr('Tudo do Free, mais:'),
    features: [
      tr('Contas ilimitadas'),
      tr('Receitas e despesas ilimitadas'),
      tr('Movimentos recorrentes'),
      tr('Investimentos (ações e ETFs) com cotações diárias'),
      tr('Bens e valores (imóveis, veículos, arte…)'),
      tr('Objetivos de poupança'),
      tr('Relatórios mensais automáticos (PDF)'),
      tr('Dashboard completo com histórico até 5 anos'),
    ],
  },
  {
    plan: 'Couple',
    title: 'Couple',
    subtitle: tr('Finanças a dois, juntos'),
    preamble: tr('Tudo do Pro, mais:'),
    features: [
      tr('Convidar 1 pessoa para o agregado'),
      tr('Contas e movimentos partilhados'),
      tr('Responsável por cada movimento e recorrente'),
      tr('Visão conjunta do orçamento'),
    ],
    highlight: true,
  },
]

const currentPlan = computed(() => subscriptionStore.plan)

function pricesFor(plan: PaidPlan): { monthly: number; annual: number } {
  const p = subscriptionStore.plans
  if (!p) return FALLBACK_PRICES[plan]
  return plan === 'Pro' ? p.pro : p.couple
}

function formatEuro(cents: number): string {
  return (cents / 100).toLocaleString(LOCALE, { ...PT_GROUPING, style: 'currency', currency: 'EUR' })
}

/** Big headline price = per-month figure (annual shows the monthly-equivalent of the yearly charge). */
function displayPrice(plan: SubscriptionPlan): string {
  if (plan === 'Free') return LOCALE === 'pt-PT' ? '0 €' : '€0'
  const prices = pricesFor(plan as PaidPlan)
  const cents = interval.value === 'annual' ? Math.round(prices.annual / 12) : prices.monthly
  return formatEuro(cents)
}

/** Sub-line shown under annual prices: total billed per year. */
function annualNote(plan: SubscriptionPlan): string | null {
  if (plan === 'Free' || interval.value !== 'annual') return null
  return tr('Faturação anual de {0}', [formatEuro(pricesFor(plan as PaidPlan).annual)])
}

function isCurrent(plan: SubscriptionPlan): boolean {
  return plan === currentPlan.value
}

/**
 * Cartão com a borda verde: o plano ATUAL do utilizador. Enquanto o plano ainda não é conhecido
 * (ou sem sessão), destaca o recomendado (Couple).
 */
function isFeatured(card: { plan: SubscriptionPlan; highlight?: boolean }): boolean {
  if (subscriptionStore.planKnown && currentPlan.value) return isCurrent(card.plan)
  return !!card.highlight
}

function buttonLabel(plan: SubscriptionPlan): string {
  if (redirecting.value === plan) return tr('A redirecionar…')
  if (isCurrent(plan)) return plan === 'Free' || !subscriptionStore.canManageBilling ? tr('Plano atual') : tr('Gerir subscrição')
  if (plan === 'Free') return tr('Mudar para Free')
  return tr('Escolher {0}', [plan])
}

/** Estilo do botão: atual / descer para Free = secundário, subir = verde cheio. */
function buttonVariant(plan: SubscriptionPlan): 'primary' | 'secondary' {
  if (isCurrent(plan) || plan === 'Free') return 'secondary'
  return 'primary'
}

const inviteOpen = ref(false)
function openInviteCode() {
  partnerOtp.value = ''
  partnerOtpError.value = ''
  inviteOpen.value = true
}

function buttonDisabled(plan: SubscriptionPlan): boolean {
  if (redirecting.value !== null || portalLoading.value || !subscriptionStore.canManageBilling) return true
  return isCurrent(plan) && plan === 'Free'
}

/** Plano escolhido por quem partilha o agregado: pede confirmação, porque o parceiro perde o acesso. */
const leavingCoupleFor = ref<SubscriptionPlan | null>(null)
const partnerName = computed(() => householdStore.members.find((m) => m.id !== authStore.user?.id)?.firstName ?? tr('A outra pessoa'))

function confirmLeaveCouple() {
  const plan = leavingCoupleFor.value
  leavingCoupleFor.value = null
  if (plan) selectPlan(plan, true)
}

async function selectPlan(plan: SubscriptionPlan, confirmed = false) {
  if (buttonDisabled(plan)) return
  if (householdStore.isCouple && plan !== 'Couple' && !confirmed) {
    leavingCoupleFor.value = plan
    return
  }

  // Current paid plan, or downgrading to Free → manage/cancel in the Stripe portal.
  if (isCurrent(plan) || plan === 'Free') {
    portalLoading.value = true
    try {
      await subscriptionStore.openPortal()
    } finally {
      portalLoading.value = false
    }
    return
  }

  // New paid plan → hosted Stripe Checkout.
  redirecting.value = plan
  try {
    await subscriptionStore.startCheckout(plan as PaidPlan, interval.value)
  } catch {
    redirecting.value = null
  }
}

/* ── Livre resolução: desistir nos primeiros 14 dias, com reembolso total ── */
const withdrawal = ref<WithdrawalOffer | null>(null)
const withdrawOpen = ref(false)
const withdrawing = ref(false)
const withdrawError = ref('')

const withdrawalAmount = computed(() => formatEuro(withdrawal.value?.amountCents ?? 0))
const withdrawalDeadline = computed(() =>
  withdrawal.value?.deadline
    ? new Date(withdrawal.value.deadline + 'T00:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
    : '',
)

async function loadWithdrawal() {
  withdrawal.value = null
  if (subscriptionStore.isFree || !subscriptionStore.canManageBilling) return
  try {
    const { data } = await subscriptionApi.getWithdrawal()
    withdrawal.value = data.eligible ? data : null
  } catch {
    /* o cartão só aparece quando se consegue confirmar o prazo */
  }
}

async function confirmWithdrawal() {
  withdrawing.value = true
  withdrawError.value = ''
  try {
    const { data } = await subscriptionApi.withdraw()
    withdrawOpen.value = false
    withdrawal.value = null
    checkoutNoticeKind.value = 'info'
    checkoutNotice.value = tr('Desistência confirmada. Vamos devolver {0} e enviámos-lhe um email com o comprovativo.', [formatEuro(data.amountCents)])
    await subscriptionStore.fetchSubscription()
    householdStore.fetchHousehold().catch(() => { /* idem */ })
  } catch (e: unknown) {
    const err = e as { rateLimitMessage?: string; response?: { data?: { message?: string } } }
    withdrawError.value = err.response?.data?.message ?? err.rateLimitMessage ?? tr('Não foi possível concluir a desistência. Tente novamente.')
  } finally {
    withdrawing.value = false
  }
}

function openInvite() {
  coupleInviteError.value = ''
  coupleInviteEmail.value = ''
  coupleInviteOpen.value = true
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

async function confirmCoupleInvite() {
  coupleInviteError.value = ''
  const email = coupleInviteEmail.value.trim()
  if (!email) { coupleInviteError.value = tr('Indique um email válido para o convite.'); return }
  if (!isValidEmail(email)) { coupleInviteError.value = tr('O email do convite parece inválido.'); return }
  coupleInviteLoading.value = true
  try {
    await coupleInvitationsApi.create(email)
    await subscriptionStore.fetchSubscription()
    try { await householdStore.fetchHousehold() } catch { /* */ }
    coupleInviteOpen.value = false
    toast.success(tr('Convite enviado'))
  } catch (e: unknown) {
    const err = e as { response?: { data?: { message?: string } } }
    coupleInviteError.value = err.response?.data?.message ?? tr('Não foi possível enviar o convite.')
  } finally {
    coupleInviteLoading.value = false
  }
}

async function submitPartnerOtp() {
  partnerOtpError.value = ''
  const code = partnerOtp.value.trim().replace(/\s/g, '')
  if (code.length !== 6 || !/^\d{6}$/.test(code)) {
    partnerOtpError.value = tr('Indique o código de 6 dígitos enviado por email.')
    return
  }
  partnerOtpLoading.value = true
  try {
    const { data } = await coupleInvitationsApi.verifyOtp(code, partnerMigratePersonalData.value)
    partnerOtp.value = ''
    authStore.setAuth(data.accessToken, userFromProfileResponse(data.user))
    inviteOpen.value = false
    toast.success(tr('Conta associada ao agregado do convite.'))
    await Promise.all([subscriptionStore.fetchSubscription(), householdStore.fetchHousehold(), notificationStore.fetchUnreadCount()])
  } catch (e: unknown) {
    const err = e as { response?: { data?: { message?: string } } }
    partnerOtpError.value = err.response?.data?.message ?? tr('Código inválido ou expirado.')
  } finally {
    partnerOtpLoading.value = false
  }
}

function cancelCoupleInvite() {
  coupleInviteOpen.value = false
  coupleInviteError.value = ''
  coupleInviteEmail.value = ''
  coupleInviteLoading.value = false
}

// Link do email de convite (?invite=code): abre logo a janela. O parâmetro só sai do URL ao fechá-la,
// para sobreviver à recarga que aplica o idioma da conta depois do login.
if (route.query.invite === 'code') openInviteCode()
// Notificação "convide o seu parceiro" (?invite=partner)
if (route.query.invite === 'partner') openInvite()
watch([inviteOpen, coupleInviteOpen], ([code, partner]) => {
  if (!code && !partner && route.query.invite) router.replace({ query: {} })
})

// Ativou o Couple e sai sem convidar ninguém → fica um lembrete no sino.
onBeforeRouteLeave(() => {
  if (!subscriptionStore.canInvite || householdStore.isCouple) return
  coupleInvitationsApi.remind()
    .then(() => notificationStore.fetchUnreadCount())
    .catch(() => { /* o servidor volta a tentar sozinho */ })
})

onMounted(async () => {
  subscriptionStore.fetchPlans()
  if (!householdStore.household) householdStore.fetchHousehold().catch(() => { /* só afeta avisos do casal */ })

  if (!subscriptionStore.subscription) {
    try { await subscriptionStore.fetchSubscription() } catch { /* */ }
  }

  // Returning from Stripe Checkout: reconcile the plan from Stripe's truth (not the URL).
  const checkout = route.query.checkout
  if (checkout === 'success') {
    checkoutNoticeKind.value = 'info'
    checkoutNotice.value = tr('Pagamento concluído. A ativar o seu plano…')
    await subscriptionStore.syncFromStripe()
    try { await householdStore.fetchHousehold() } catch { /* */ }
    if (subscriptionStore.plan !== 'Free') {
      checkoutNoticeKind.value = 'info'
      checkoutNotice.value = tr('Plano ativado com sucesso!')
    } else {
      // Pagou mas o plano ainda não confirmou (subscrição incompleta/em processamento).
      checkoutNoticeKind.value = 'error'
      checkoutNotice.value = tr('Não foi possível confirmar a subscrição. Se o pagamento foi efetuado, aguarde um momento e atualize a página.')
    }
  } else if (checkout === 'cancel') {
    checkoutNoticeKind.value = 'error'
    checkoutNotice.value = tr('Subscrição não concluída. Não foi efetuada nenhuma cobrança.')
  }

  if (checkout) {
    // Clean the query so a refresh doesn't re-trigger the notice.
    router.replace({ query: {} })
  }
  loadWithdrawal()
})
</script>

<template>
  <div class="sub-page">
    <!-- Top bar -->
    <header class="top-bar">
      <UiButton variant="ghost" size="sm" @click="router.push('/overview')">
        <template #icon>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
        </template>
        {{ tr('Voltar') }}
      </UiButton>
    </header>

    <main class="sub-content">
      <!-- Hero -->
      <div class="hero">
        <h1 class="hero-title">{{ tr('Planos que crescem consigo') }}</h1>
        <p class="hero-subtitle">{{ tr('Comece grátis e mude de plano quando quiser. Cancele a qualquer momento.') }}</p>
      </div>

      <div v-if="subscriptionStore.error" class="banner banner--error" role="alert">{{ subscriptionStore.error }}</div>
      <div v-if="checkoutNotice" class="banner" :class="checkoutNoticeKind === 'error' ? 'banner--error' : 'banner--info'" role="status">{{ checkoutNotice }}</div>

      <!-- Convite recebido: por cima dos planos, para se ver sem scroll (também no telemóvel) -->
      <section v-if="!householdStore.isCouple && !isCurrent('Couple')" class="code-bar">
        <span class="code-bar-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-10 6L2 7"/></svg>
        </span>
        <p class="code-bar-text">
          <strong>{{ tr('Recebeu um convite?') }}</strong>
          {{ tr('Junte-se ao agregado com o código que recebeu por email.') }}
        </p>
        <UiButton variant="secondary" class="code-bar-btn" @click="openInviteCode">{{ tr('Introduzir código') }}</UiButton>
      </section>

      <!-- Billing interval toggle -->
      <div class="interval-row">
        <SegmentedControl v-model="interval" :options="intervalOptions" :aria-label="tr('Periodicidade')" />
        <span class="ui-badge ui-badge--brand">{{ tr('2 meses grátis no anual') }}</span>
      </div>

      <!-- Invite partner (only when already on a paid Couple plan) -->
      <section v-if="subscriptionStore.canInvite && !householdStore.isCouple" class="invite-cta">
        <div>
          <h2 class="invite-cta-title">{{ tr('Tem o plano Couple') }}</h2>
          <p class="invite-cta-text">{{ tr('Convide o seu parceiro para partilharem contas, movimentos e orçamento.') }}</p>
        </div>
        <UiButton @click="openInvite">{{ tr('Convidar parceiro') }}</UiButton>
      </section>

      <!-- Plans grid -->
      <div class="plans-grid">
        <article
          v-for="card in planCards"
          :key="card.plan"
          class="plan-card"
          :class="{ 'plan-card--featured': isFeatured(card), 'plan-card--current': isCurrent(card.plan) }"
        >
          <div class="plan-body">
            <div class="plan-head">
              <h2 class="plan-name">{{ card.title }}</h2>
              <div class="plan-badges">
                <span v-if="isCurrent(card.plan)" class="ui-badge ui-badge--success">{{ tr('Plano atual') }}</span>
                <span v-else-if="card.highlight" class="ui-badge ui-badge--brand">{{ tr('Recomendado') }}</span>
              </div>
            </div>
            <p class="plan-subtitle">{{ card.subtitle }}</p>
            <p class="plan-price">
              <span class="plan-price-value">{{ displayPrice(card.plan) }}</span>
              <span class="plan-price-period">{{ tr('/mês') }}</span>
            </p>
            <p class="plan-annual-note">{{ annualNote(card.plan) ?? ' ' }}</p>

            <UiButton
              class="plan-cta"
              block
              :variant="buttonVariant(card.plan)"
              :disabled="buttonDisabled(card.plan)"
              :loading="redirecting === card.plan"
              @click="selectPlan(card.plan)"
            >
              {{ buttonLabel(card.plan) }}
            </UiButton>

            <div class="plan-divider"></div>

            <p v-if="card.preamble" class="plan-preamble">{{ card.preamble }}</p>
            <ul class="plan-features">
              <li v-for="feature in card.features" :key="feature">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                {{ feature }}
              </li>
            </ul>
          </div>
        </article>
      </div>

      <p v-if="!subscriptionStore.canManageBilling" class="billing-owner-note">
        {{ tr('A subscrição é gerida por quem a paga.') }}
      </p>

      <!-- Livre resolução (só durante os 14 dias) -->
      <section v-if="withdrawal" class="invite-cta withdraw-card">
        <div>
          <h2 class="invite-cta-title">{{ tr('Mudou de ideias?') }}</h2>
          <p class="invite-cta-text">{{ tr('Pode desistir da subscrição até {0} e recebe de volta tudo o que pagou ({1}).', [withdrawalDeadline, withdrawalAmount]) }}</p>
        </div>
        <UiButton variant="secondary" @click="withdrawOpen = true">{{ tr('Desistir da subscrição') }}</UiButton>
      </section>
      <BaseModal v-if="withdrawOpen" :title="tr('Desistir da subscrição')" size="sm" @close="withdrawOpen = false">
        <ul class="withdraw-list">
          <li>{{ tr('Devolvemos {0} para o meio de pagamento que usou.', [withdrawalAmount]) }}</li>
          <li>{{ tr('O plano {0} termina já e passa ao plano Free.', [subscriptionStore.plan]) }}</li>
          <li v-if="householdStore.isCouple">{{ tr('{0} deixa de ter acesso ao agregado e passa a ter um só seu, vazio.', [partnerName]) }}</li>
          <li>{{ tr('Os seus dados não são apagados.') }}</li>
        </ul>
        <p v-if="withdrawError" class="otp-msg otp-msg--error" role="alert">{{ withdrawError }}</p>
        <template #footer>
          <UiButton variant="secondary" :disabled="withdrawing" @click="withdrawOpen = false">{{ tr('Manter a subscrição') }}</UiButton>
          <UiButton variant="danger" :loading="withdrawing" @click="confirmWithdrawal">{{ tr('Confirmar desistência') }}</UiButton>
        </template>
      </BaseModal>
    </main>

    <BaseModal v-if="leavingCoupleFor" :title="tr('Terminar o plano Couple?')" size="sm" @close="leavingCoupleFor = null">
      <ul class="withdraw-list">
        <li>{{ tr('{0} deixa de ter acesso ao agregado e passa a ter um só seu, vazio.', [partnerName]) }}</li>
        <li>{{ tr('O histórico partilhado fica consigo.') }}</li>
        <li>{{ leavingCoupleFor === 'Free' ? tr('Se cancelar, isto só acontece no fim do período já pago.') : tr('Acontece assim que confirmar a mudança no Stripe.') }}</li>
      </ul>
      <template #footer>
        <UiButton variant="secondary" @click="leavingCoupleFor = null">{{ tr('Manter o Couple') }}</UiButton>
        <UiButton variant="danger" @click="confirmLeaveCouple">{{ tr('Continuar') }}</UiButton>
      </template>
    </BaseModal>

    <!-- Aceitar convite (faixa por cima dos planos) -->
    <BaseModal
      v-if="inviteOpen"
      :title="tr('Aceitar convite')"
      :subtitle="tr('Introduza o código que recebeu por email para se juntar ao agregado.')"
      size="sm"
      @close="inviteOpen = false"
    >
      <form id="invite-code-form" @submit.prevent="submitPartnerOtp">
        <input
          v-model="partnerOtp"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          class="otp-input"
          placeholder="000000"
          :disabled="partnerOtpLoading"
          :aria-label="tr('Código de 6 dígitos')"
        />
        <label class="otp-migrate">
          <input v-model="partnerMigratePersonalData" type="checkbox" :disabled="partnerOtpLoading" />
          <span>{{ tr('Levar os meus dados para o agregado') }}</span>
        </label>
        <p v-if="!subscriptionStore.isFree" class="otp-msg">{{ tr('Ao juntar-se, a sua subscrição atual ({0}) é cancelada e devolvemos-lhe a parte que ainda não usou.', [subscriptionStore.plan]) }}</p>
        <p v-if="partnerOtpError" class="otp-msg otp-msg--error" role="alert">{{ partnerOtpError }}</p>
      </form>
      <template #footer>
        <UiButton variant="secondary" :disabled="partnerOtpLoading" @click="inviteOpen = false">{{ tr('Cancelar') }}</UiButton>
        <UiButton type="submit" form="invite-code-form" :loading="partnerOtpLoading">
          {{ partnerOtpLoading ? tr('A validar…') : tr('Validar') }}
        </UiButton>
      </template>
    </BaseModal>

    <!-- Couple invite modal -->
    <div
      v-if="coupleInviteOpen"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="couple-invite-title"
      @click.self="cancelCoupleInvite"
    >
      <div class="modal-card">
        <h2 id="couple-invite-title" class="modal-title">{{ tr('Convidar parceiro') }}</h2>
        <p class="modal-text">
          {{ tr('Introduza o email da pessoa que quer convidar para o seu agregado') }} <strong>Couple</strong>{{ tr('. Ela recebe um convite por email para se juntar.') }}
        </p>
        <label class="field">
          <span class="field-label">{{ tr('Email do convidado') }}</span>
          <input
            v-model="coupleInviteEmail"
            type="email"
            class="field-input"
            :class="{ 'field-input--error': coupleInviteError }"
            :placeholder="tr('email@exemplo.com')"
            autocomplete="email"
            :disabled="coupleInviteLoading"
          />
        </label>
        <p v-if="coupleInviteError" class="field-error">{{ coupleInviteError }}</p>
        <div class="modal-actions">
          <UiButton variant="secondary" :disabled="coupleInviteLoading" @click="cancelCoupleInvite">{{ tr('Cancelar') }}</UiButton>
          <UiButton :loading="coupleInviteLoading" @click="confirmCoupleInvite">
            {{ coupleInviteLoading ? tr('A confirmar…') : tr('Confirmar') }}
          </UiButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.withdraw-card {
  margin-top: var(--space-6);
}
.billing-owner-note {
  margin: var(--space-6) 0 0;
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.withdraw-list {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding-left: var(--space-5);
  color: var(--color-text-secondary);
}

.sub-page {
  min-height: 100vh;
  background: var(--color-bg);
  color: var(--color-text);
}

/* ── Top bar ── */
.top-bar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  height: 56px;
  padding: 0 var(--space-4);
  background: var(--color-header-bg);
  border-bottom: 1px solid var(--color-header-border);
}

.sub-content {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 var(--space-6) var(--space-12);
}

/* ── Hero ── */
.hero {
  text-align: center;
  padding: var(--space-10) 0 var(--space-6);
}

.hero-title {
  margin: 0;
  font-size: var(--text-2xl);
  font-weight: var(--weight-bold);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
}

.hero-subtitle {
  margin: var(--space-2) 0 0;
  font-size: var(--text-base);
  color: var(--color-text-muted);
}

/* ── Banners ── */
.banner {
  max-width: 720px;
  margin: 0 auto var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  text-align: center;
}

.banner--error {
  background: var(--color-danger-soft);
  color: var(--color-danger);
  border: 1px solid var(--color-danger-border);
}

.banner--info {
  background: var(--color-primary-soft);
  color: var(--color-primary-text);
  border: 1px solid var(--color-primary-soft-border);
}

/* ── Interval toggle ── */
.interval-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  flex-wrap: wrap;
  margin-bottom: var(--space-8);
}

/* ── Invite CTA ── */
.invite-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
  margin: 0 0 var(--space-6);
  padding: var(--space-4) var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.invite-cta-title {
  margin: 0;
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.invite-cta-text {
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
}

/* ── Plans grid ── */
.plans-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-5);
  align-items: stretch;
  margin-bottom: var(--space-8);
}

.plan-card {
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
  transition: border-color var(--transition-base);
}

.plan-card:not(.plan-card--featured):hover {
  border-color: var(--color-border-strong);
}

.plan-card--featured {
  border: 2px solid var(--color-primary);
  /* compensa a borda de 2px para manter o alinhamento interno */
  padding: calc(var(--space-6) - 1px);
}

.plan-body {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.plan-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: 24px;
}

.plan-badges {
  display: flex;
  gap: var(--space-1);
}

.plan-name {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.plan-subtitle {
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.plan-price {
  margin: var(--space-5) 0 0;
  display: flex;
  align-items: baseline;
  gap: var(--space-1);
}

.plan-price-value {
  font-size: var(--text-3xl);
  font-weight: var(--weight-bold);
  letter-spacing: var(--tracking-tight);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
}

.plan-price-period {
  font-size: var(--text-base);
  color: var(--color-text-muted);
}

.plan-annual-note {
  margin: var(--space-1) 0 0;
  min-height: 1.2em;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.plan-cta {
  margin-top: var(--space-5);
}

.plan-divider {
  height: 1px;
  margin: var(--space-6) 0 var(--space-5);
  background: var(--color-border-subtle);
}

.plan-preamble {
  margin: 0 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.plan-features {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.plan-features li {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  font-size: var(--text-base);
  line-height: 1.45;
  color: var(--color-text);
}

.plan-features li svg {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--color-primary-text);
}

/* ── Aceitar convite ── */
.code-bar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  max-width: 720px;
  margin: 0 auto var(--space-6);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
.code-bar-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--color-primary-soft);
  color: var(--color-primary-text);
}
.code-bar-text {
  margin: 0;
  flex: 1;
  min-width: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.code-bar-text strong {
  display: block;
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
@media (max-width: 480px) {
  .code-bar {
    flex-wrap: wrap;
  }
  .code-bar-btn {
    width: 100%;
  }
}

.otp-input {
  width: 100%;
  height: 44px;
  text-align: center;
  padding: 0 var(--space-3);
  letter-spacing: 0.4em;
  font-size: var(--text-lg);
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-control-border);
  background: var(--color-surface);
  color: var(--color-text-strong);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.otp-input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring-input);
}

.otp-migrate {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  margin: var(--space-3) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  cursor: pointer;
}

.otp-migrate input {
  flex-shrink: 0;
  accent-color: var(--color-primary);
}

.otp-msg {
  margin: var(--space-2) 0 0;
  font-size: var(--text-sm);
}

.otp-msg--error { color: var(--color-danger); }

/* ── Modal ── */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-modal-overlay);
  backdrop-filter: blur(4px);
}

.modal-card {
  width: 100%;
  max-width: 460px;
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.modal-title {
  margin: 0 0 var(--space-2);
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.modal-text {
  margin: 0 0 var(--space-5);
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-text-muted);
}

.modal-text strong {
  color: var(--color-text-strong);
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-5);
}

/* ── Fields ── */
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.field-input {
  height: 40px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-control-border);
  border-radius: var(--radius-sm);
  font-size: var(--text-base);
  font-family: inherit;
  background: var(--color-surface);
  color: var(--color-text);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.field-input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring-input);
}

.field-input--error {
  border-color: var(--color-danger);
}

.field-input:disabled {
  background: var(--color-surface-muted);
  cursor: not-allowed;
}

.field-error {
  margin: 6px 0 0;
  font-size: var(--text-sm);
  color: var(--color-danger);
}

@media (max-width: 960px) {
  .plans-grid {
    grid-template-columns: minmax(0, 1fr);
    max-width: 480px;
    margin-left: auto;
    margin-right: auto;
  }
}

@media (max-width: 720px) {
  .sub-content { padding: 0 var(--space-4) var(--space-10); }
  .hero { padding-top: var(--space-8); }
  .hero-title { font-size: var(--text-xl); }
  .plan-card { padding: var(--space-5); }
  .plan-card--featured { padding: calc(var(--space-5) - 1px); }
}
</style>
