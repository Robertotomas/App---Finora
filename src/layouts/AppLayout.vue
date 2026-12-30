<script setup lang="ts">
import { lang, tr, type Lang } from '@/i18n'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { useHouseholdStore } from '@/stores/household'
import { useSubscriptionStore } from '@/stores/subscription'
import AppLogo from '@/components/AppLogo.vue'
import PartnerLeftModal from '@/components/PartnerLeftModal.vue'
import NotificationBell from '@/components/NotificationBell.vue'
import NewsMenu from '@/components/NewsMenu.vue'
import FeedbackModal from '@/components/FeedbackModal.vue'
import GlobalSearch from '@/components/GlobalSearch.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import ShellIcon, { type ShellIconName } from '@/components/shell/ShellIcon.vue'
import { useNotificationStore } from '@/stores/notifications'

const authStore = useAuthStore()
const themeStore = useThemeStore()
const householdStore = useHouseholdStore()
const subscriptionStore = useSubscriptionStore()
const notificationStore = useNotificationStore()
const route = useRoute()
const router = useRouter()
const userMenuOpen = ref(false)
const quickActionOpen = ref(false)

function toggleQuickAction() {
  quickActionOpen.value = !quickActionOpen.value
}

function quickAction(path: string) {
  quickActionOpen.value = false
  router.push(path)
}

const SIDEBAR_KEY = 'finora-sidebar-collapsed'
const sidebarCollapsed = ref(localStorage.getItem(SIDEBAR_KEY) === 'true')

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value
  localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed.value))
}

/* ── Mobile: sidebar como gaveta (overlay) ── */
const MOBILE_QUERY = '(max-width: 768px)'
const mobileMq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null
const isMobile = ref(mobileMq?.matches ?? false)
const drawerOpen = ref(false)

/** No mobile a gaveta mostra sempre os rótulos, mesmo que o desktop esteja recolhido. */
const collapsed = computed(() => sidebarCollapsed.value && !isMobile.value)

function onMqChange(e: MediaQueryListEvent) {
  isMobile.value = e.matches
  if (!e.matches) drawerOpen.value = false
}

function closeDrawer() {
  drawerOpen.value = false
}

watch(() => route.fullPath, closeDrawer)

/* ── Feedback: aberto pelo menu ou pelo aviso de resposta (?feedback=<id>) ── */
const feedbackOpen = ref(false)
const feedbackTicketId = computed(() => (typeof route.query.feedback === 'string' ? route.query.feedback : undefined))

function openFeedback() {
  drawerOpen.value = false
  feedbackOpen.value = true
}

function closeFeedback() {
  feedbackOpen.value = false
  if (feedbackTicketId.value) router.replace({ query: { ...route.query, feedback: undefined } })
}

const mainRef = ref<HTMLElement | null>(null)
function focusMain() {
  mainRef.value?.focus()
}
// O scroll é do <main>, não da janela: sem isto uma página nova abria a meio.
watch(() => route.name, () => mainRef.value?.scrollTo({ top: 0, behavior: 'instant' }))
/** Nome da página nova, lido por leitores de ecrã (numa SPA a navegação é silenciosa). */
const announcedPage = ref('')
watch(
  () => [route.name, route.query.tab],
  () => setTimeout(() => { announcedPage.value = document.title.split(' | ')[0] }, 100),
)

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (drawerOpen.value) drawerOpen.value = false
  userMenuOpen.value = false
  quickActionOpen.value = false
}

function logout() {
  userMenuOpen.value = false
  authStore.logout()
  // Recarrega a página: limpa as stores, para a próxima conta neste browser nunca ver dados desta.
  window.location.replace(router.resolve({ name: 'entrar' }).href)
}

function toggleMenu() {
  userMenuOpen.value = !userMenuOpen.value
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as Element
  if (userMenuOpen.value && !target.closest('.user-menu')) {
    userMenuOpen.value = false
  }
  if (quickActionOpen.value && !target.closest('.quick-action-menu')) {
    quickActionOpen.value = false
  }
}

onMounted(async () => {
  authStore.syncPendingLanguage()
  mobileMq?.addEventListener('change', onMqChange)
  document.addEventListener('keydown', onKeydown)

  if (authStore.isAuthenticated) {
    try {
      await Promise.all([
        householdStore.fetchHousehold(),
        subscriptionStore.fetchSubscription(),
      ])
    } catch {
      /* handled in store */
    }
  }
  document.addEventListener('click', handleClickOutside)

  if (authStore.isAuthenticated) {
    notificationStore.startPolling()
  }
})

onUnmounted(() => {
  mobileMq?.removeEventListener('change', onMqChange)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('click', handleClickOutside)
  notificationStore.stopPolling()
})

const planLabel = computed(() => {
  return subscriptionStore.plan
})

const planManageLabel = computed(() =>
  subscriptionStore.plan === 'Free' ? tr('Atualizar plano') : tr('Gerir plano'),
)

function goToSubscription() {
  userMenuOpen.value = false
  router.push({ name: 'subscricao' })
}

function goToProfile() {
  userMenuOpen.value = false
  router.push({ name: 'perfil' })
}

function goToHousehold() {
  userMenuOpen.value = false
  router.push({ name: 'agregado' })
}

/** Household: plano Couple OU agregado ainda tipo casal (ex.: após mudar para Free/Pro — precisa disto para sair do casal). */
const showHouseholdInUserMenu = computed(
  () =>
    subscriptionStore.plan === 'Couple' ||
    householdStore.isCouple ||
    householdStore.hasPartnerLeftNotice,
)

const fullName = computed(() =>
  [authStore.user?.firstName, authStore.user?.lastName].filter(Boolean).join(' '),
)

interface NavItem {
  to: string
  label: string
  icon: ShellIconName
}

const quickActions: NavItem[] = [
  { to: '/transactions?tab=movements&action=new', label: tr('Movimento'), icon: 'swap' },
  { to: '/transactions?tab=recurring&action=new', label: tr('Recorrente'), icon: 'clock' },
  { to: '/accounts?action=new', label: tr('Conta'), icon: 'wallet' },
  { to: '/assets?action=new', label: tr('Bem e valor'), icon: 'gem' },
  { to: '/investments?action=new', label: tr('Investimento'), icon: 'trending' },
  { to: '/goals?tab=active&action=new', label: tr('Objetivo'), icon: 'target' },
  { to: '/monthly-plan', label: tr('Plano Mensal'), icon: 'calendar-check' },
  { to: '/calendar?action=new', label: tr('Lembrete'), icon: 'bell' },
]

const themeOptions: { mode: 'light' | 'dark' | 'system'; label: string; icon: ShellIconName }[] = [
  { mode: 'light', label: tr('Claro'), icon: 'sun' },
  { mode: 'dark', label: tr('Escuro'), icon: 'moon' },
  { mode: 'system', label: tr('Sistema'), icon: 'monitor' },
]

const languageOptions: { value: Lang; label: string }[] = [
  { value: 'pt', label: tr('Português') },
  { value: 'en', label: tr('Inglês') },
]

const planningItems: NavItem[] = [
  { to: '/monthly-plan', label: tr('Plano Mensal'), icon: 'calendar-check' },
  { to: '/goals', label: tr('Objetivos'), icon: 'target' },
]

const movimentsSubItems: (NavItem & { tabKey: string })[] = [
  { to: '/transactions?tab=dashboard', label: tr('Resumo'), tabKey: 'dashboard', icon: 'grid' },
  { to: '/transactions?tab=movements', label: tr('Movimentos'), tabKey: 'movements', icon: 'swap' },
  { to: '/transactions?tab=recurring', label: tr('Recorrentes'), tabKey: 'recurring', icon: 'clock' },
]

const patrimonioItems: NavItem[] = [
  { to: '/accounts', label: tr('Contas'), icon: 'wallet' },
  { to: '/investments', label: tr('Investimentos'), icon: 'trending' },
  { to: '/assets', label: tr('Bens e Valores'), icon: 'gem' },
]

const toolsItems: NavItem[] = [
  { to: '/reports', label: tr('Relatórios'), icon: 'report' },
]

const navSections = computed(() => [
  { title: tr('Planeamento'), items: planningItems.map((i) => ({ ...i, active: isActive(i.to) })) },
  { title: tr('Atividade'), items: movimentsSubItems.map((i) => ({ ...i, active: isMovimentsSubActive(i.tabKey) })) },
  { title: tr('Património'), items: patrimonioItems.map((i) => ({ ...i, active: isActive(i.to) })) },
  { title: tr('Ferramentas'), items: toolsItems.map((i) => ({ ...i, active: isActive(i.to) })) },
])

function isMovimentsSubActive(tabKey: string) {
  if (!route.path.startsWith('/transactions')) return false
  const tab = route.query.tab as string | undefined
  if (tabKey === 'dashboard') return !tab || tab === 'dashboard'
  return tab === tabKey
}

function isActive(path: string) {
  if (path === '/overview') return route.path === '/overview'
  return route.path.startsWith(path)
}
</script>

<template>
  <div class="app-layout">
    <!-- Teclado/leitores de ecrã: saltar o menu e anunciar a mudança de página -->
    <a href="#main-content" class="skip-link" @click.prevent="focusMain">{{ tr('Saltar para o conteúdo') }}</a>
    <span class="sr-only" role="status" aria-live="polite">{{ announcedPage }}</span>

    <!-- Barra superior - largura total -->
    <header class="top-header">
      <button
        v-if="authStore.isAuthenticated"
        type="button"
        class="shell-icon-btn header-menu-btn"
        :aria-label="tr('Abrir menu')"
        :aria-expanded="drawerOpen"
        @click="drawerOpen = true"
      >
        <ShellIcon name="menu" :size="20" />
      </button>

      <RouterLink to="/overview" class="header-brand" :aria-label="tr('FinoraFlow — ir para o painel')">
        <AppLogo :size="28" class="header-brand-img" />
      </RouterLink>

      <div class="header-actions">
        <GlobalSearch v-if="authStore.isAuthenticated" class="header-search" />

        <!-- Ação rápida "+" -->
        <div v-if="authStore.isAuthenticated" class="quick-action-menu">
          <UiButton
            variant="secondary"
            icon-only
            class="quick-action-btn"
            :aria-label="tr('Adicionar')"
            :title="tr('Adicionar')"
            :aria-expanded="quickActionOpen"
            @click.stop="toggleQuickAction"
          >
            <template #icon><ShellIcon name="plus" :size="16" /></template>
          </UiButton>
          <Transition name="dropdown">
            <div v-show="quickActionOpen" class="shell-menu quick-action-dropdown" role="menu">
              <span class="shell-menu-label">{{ tr('Adicionar') }}</span>
              <button
                v-for="qa in quickActions"
                :key="qa.to"
                type="button"
                role="menuitem"
                class="shell-menu-item"
                @click="quickAction(qa.to)"
              >
                <ShellIcon :name="qa.icon" :size="16" />
                {{ qa.label }}
              </button>
            </div>
          </Transition>
        </div>

        <NewsMenu v-if="authStore.isAuthenticated" />
        <NotificationBell v-if="authStore.isAuthenticated" />

        <div class="user-menu">
          <button
            type="button"
            class="user-trigger"
            :class="{ 'is-open': userMenuOpen }"
            :aria-expanded="userMenuOpen"
            aria-haspopup="menu"
            @click.stop="toggleMenu"
          >
            <UserAvatar
              v-if="authStore.isAuthenticated"
              :first-name="authStore.user?.firstName"
              :last-name="authStore.user?.lastName"
              :size="32"
            />
            <span v-if="authStore.isAuthenticated" class="user-name">{{ fullName }}</span>
            <span v-else class="user-name user-name--guest">{{ tr('Visitante') }}</span>
            <ShellIcon name="chevron-down" :size="16" class="user-chevron" />
          </button>
          <Transition name="dropdown">
            <div v-show="userMenuOpen" class="shell-menu user-dropdown" role="menu">
              <template v-if="authStore.isAuthenticated">
                <!-- Cabeçalho de perfil -->
                <div class="dropdown-profile">
                  <UserAvatar :first-name="authStore.user?.firstName" :last-name="authStore.user?.lastName" :size="36" />
                  <div class="dropdown-profile-info">
                    <span class="dropdown-profile-name">{{ fullName }}</span>
                    <span class="dropdown-profile-email">{{ authStore.user?.email }}</span>
                  </div>
                </div>

                <div class="shell-menu-divider" />

                <button type="button" role="menuitem" class="shell-menu-item" @click="goToSubscription">
                  <ShellIcon name="upgrade" :size="16" />
                  <span class="dropdown-item-label">{{ planManageLabel }}</span>
                </button>
                <button type="button" role="menuitem" class="shell-menu-item" @click="goToProfile">
                  <ShellIcon name="user" :size="16" />
                  <span class="dropdown-item-label">{{ tr('Perfil') }}</span>
                </button>
                <button v-if="showHouseholdInUserMenu" type="button" role="menuitem" class="shell-menu-item" @click="goToHousehold">
                  <ShellIcon name="users" :size="16" />
                  <span class="dropdown-item-label">{{ tr('Agregado') }}</span>
                </button>

                <div class="shell-menu-divider" />
              </template>

              <!-- Aparência (tema sempre visível, também para visitantes) -->
              <!-- Aparência e idioma: a opção escolhida destaca-se, as outras ficam esbatidas -->
              <span class="shell-menu-label">{{ tr('Aparência') }}</span>
              <button
                v-for="opt in themeOptions"
                :key="opt.mode"
                type="button"
                role="menuitemradio"
                class="shell-menu-item menu-choice"
                :class="{ active: themeStore.mode === opt.mode }"
                :aria-checked="themeStore.mode === opt.mode"
                @click="themeStore.setMode(opt.mode)"
              >
                <ShellIcon :name="opt.icon" :size="16" />
                <span class="dropdown-item-label">{{ opt.label }}</span>
                <ShellIcon v-if="themeStore.mode === opt.mode" name="check" :size="16" class="dropdown-check" />
              </button>

              <div class="shell-menu-divider" />
              <span class="shell-menu-label">{{ tr('Idioma') }}</span>
              <button
                v-for="opt in languageOptions"
                :key="opt.value"
                type="button"
                role="menuitemradio"
                class="shell-menu-item menu-choice"
                :class="{ active: lang === opt.value }"
                :aria-checked="lang === opt.value"
                @click="authStore.setLanguage(opt.value)"
              >
                <span class="dropdown-item-label">{{ opt.label }}</span>
                <ShellIcon v-if="lang === opt.value" name="check" :size="16" class="dropdown-check" />
              </button>

              <template v-if="authStore.isAuthenticated">
                <div class="shell-menu-divider" />
                <button type="button" role="menuitem" class="shell-menu-item shell-menu-item--danger" @click="logout">
                  <ShellIcon name="logout" :size="16" />
                  <span class="dropdown-item-label">{{ tr('Terminar sessão') }}</span>
                </button>
              </template>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <!-- Sidebar + conteúdo (abaixo da barra superior) -->
    <div class="content-row">
      <Transition name="backdrop">
        <div v-if="drawerOpen" class="drawer-backdrop" aria-hidden="true" @click="closeDrawer" />
      </Transition>

      <aside
        class="sidebar"
        :class="{ collapsed, open: drawerOpen }"
        :inert="isMobile && !drawerOpen"
      >
        <!-- Cabeçalho da gaveta (só mobile) -->
        <div class="drawer-head">
          <AppLogo :size="28" :inverse="!themeStore.isDark" class="header-brand-img" />
          <button type="button" class="shell-icon-btn" :aria-label="tr('Fechar menu')" @click="closeDrawer">
            <ShellIcon name="x" :size="20" />
          </button>
        </div>

        <div v-if="authStore.isAuthenticated" class="sidebar-plan">
          <RouterLink
            v-if="subscriptionStore.planKnown"
            :to="{ name: 'subscricao' }"
            class="sidebar-plan-badge"
            :aria-label="`${planLabel} — ${tr('Ver planos e subscrição')}`"
          >
            {{ planLabel }}
          </RouterLink>
          <!-- Plano ainda por saber (1.º login neste browser): marcador neutro em vez de "Free" -->
          <span v-else class="sidebar-plan-badge sidebar-plan-badge--loading" aria-hidden="true"></span>
          <span
            v-if="!collapsed && subscriptionStore.plan === 'Couple' && householdStore.displayName"
            class="sidebar-household-name"
          >
            {{ householdStore.displayName }}
          </span>
        </div>

        <nav v-if="authStore.isAuthenticated" class="sidebar-nav" :aria-label="tr('Navegação principal')">
          <RouterLink
            to="/overview"
            class="sidebar-link"
            :class="{ active: isActive('/overview') }"
            :title="collapsed ? tr('Início') : undefined"
          >
            <ShellIcon name="home" class="sidebar-icon" />
            <span class="sidebar-label">{{ tr('Início') }}</span>
          </RouterLink>
          <RouterLink
            to="/calendar"
            class="sidebar-link"
            :class="{ active: isActive('/calendar') }"
            :title="collapsed ? tr('Calendário') : undefined"
          >
            <ShellIcon name="calendar" class="sidebar-icon" />
            <span class="sidebar-label">{{ tr('Calendário') }}</span>
          </RouterLink>

          <div v-for="section in navSections" :key="section.title" class="sidebar-section">
            <span class="ui-label sidebar-section-title">{{ section.title }}</span>
            <RouterLink
              v-for="item in section.items"
              :key="item.to"
              :to="item.to"
              class="sidebar-link"
              :class="{ active: item.active }"
              :title="collapsed ? item.label : undefined"
            >
              <ShellIcon :name="item.icon" class="sidebar-icon" />
              <span class="sidebar-label">{{ item.label }}</span>
            </RouterLink>
          </div>
        </nav>
        <div v-else class="sidebar-guest">
          <RouterLink to="/login" class="sidebar-link">{{ tr('Entrar') }}</RouterLink>
          <RouterLink to="/register" class="sidebar-link sidebar-link--register">{{ tr('Registar') }}</RouterLink>
        </div>

        <!-- Por cima da linha; por baixo fica só o "Recolher menu" -->
        <div v-if="authStore.isAuthenticated" class="sidebar-feedback">
          <button
            type="button"
            class="sidebar-link sidebar-feedback-btn"
            :title="collapsed ? tr('Enviar feedback') : undefined"
            :aria-label="tr('Enviar feedback')"
            @click="openFeedback"
          >
            <ShellIcon name="message" class="sidebar-icon" />
            <span class="sidebar-label">{{ tr('Enviar feedback') }}</span>
          </button>
        </div>
        <div v-if="authStore.isAuthenticated" class="sidebar-foot">
          <button
            type="button"
            class="sidebar-collapse-btn"
            :title="collapsed ? tr('Expandir menu') : tr('Recolher menu')"
            :aria-label="collapsed ? tr('Expandir menu') : tr('Recolher menu')"
            @click="toggleSidebar"
          >
            <ShellIcon :name="collapsed ? 'panel-open' : 'panel-close'" :size="16" />
            <span class="sidebar-label">{{ tr('Recolher menu') }}</span>
          </button>
        </div>
      </aside>

      <main id="main-content" ref="mainRef" class="main-content" tabindex="-1">
        <div class="main-inner">
          <RouterView />
        </div>
      </main>
    </div>

    <PartnerLeftModal v-if="authStore.isAuthenticated" />
    <FeedbackModal
      v-if="authStore.isAuthenticated && (feedbackOpen || feedbackTicketId)"
      :key="feedbackTicketId"
      :ticket-id="feedbackTicketId"
      @close="closeFeedback"
    />
  </div>
</template>

<style scoped src="./layout.css"></style>
