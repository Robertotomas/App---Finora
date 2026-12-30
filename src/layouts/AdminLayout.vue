<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import AppLogo from '@/components/AppLogo.vue'
import AdminBell from '@/components/admin/AdminBell.vue'
import AdminGate from '@/components/admin/AdminGate.vue'
import ShellIcon, { type ShellIconName } from '@/components/shell/ShellIcon.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { adminApi, adminCodeRequired, adminUnlocked } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'

/**
 * Layout do backoffice, com menu próprio. É só interface: quem protege os dados é o servidor (AdminOnlyAttribute),
 * que responde 404 a qualquer outra conta e exige o código da app de autenticação.
 */
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

/** Páginas do backoffice: acrescentar aqui (e no router) as que vierem. */
const navItems: { name: string; label: string; icon: ShellIconName }[] = [
  { name: 'admin-dashboard', label: tr('Dashboard'), icon: 'grid' },
  { name: 'admin-feedback', label: tr('Feedback'), icon: 'message' },
  { name: 'admin-novidades', label: tr('Novidades'), icon: 'megaphone' },
  { name: 'admin-datas-fiscais', label: tr('Datas fiscais'), icon: 'calendar' },
]
const themeOptions: { mode: 'light' | 'dark' | 'system'; label: string; icon: ShellIconName }[] = [
  { mode: 'light', label: tr('Claro'), icon: 'sun' },
  { mode: 'dark', label: tr('Escuro'), icon: 'moon' },
  { mode: 'system', label: tr('Sistema'), icon: 'monitor' },
]

const allowed = ref(false)
const failed = ref(false)
/** As páginas só montam depois do 1.º código; a partir daí ficam montadas, mesmo que a sessão expire. */
const everUnlocked = ref(false)
watch(adminUnlocked, (v) => { if (v) everUnlocked.value = true }, { immediate: true })

async function check() {
  failed.value = false
  try {
    await adminApi.checkSession()
    allowed.value = true
  } catch (e) {
    // Deixou de ser a conta de administração: a sessão guardada no browser está desatualizada.
    if ((e as { response?: { status?: number } }).response?.status === 404) logout()
    else failed.value = true
  }
}

async function logout() {
  menuOpen.value = false
  await adminApi.closeSession()
  authStore.logout()
  window.location.replace(router.resolve({ name: 'entrar' }).href) // recarrega: não fica nada em memória
}

function lock() {
  menuOpen.value = false
  adminApi.closeSession()
}

/* ── Menu lateral (gaveta no telemóvel) e menu do utilizador ── */
const SIDEBAR_KEY = 'finora-sidebar-collapsed'
const sidebarCollapsed = ref(localStorage.getItem(SIDEBAR_KEY) === 'true')
const mobileMq = window.matchMedia('(max-width: 768px)')
const isMobile = ref(mobileMq.matches)
const drawerOpen = ref(false)
const menuOpen = ref(false)
const collapsed = computed(() => sidebarCollapsed.value && !isMobile.value)

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value
  localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed.value))
}
function onMqChange(e: MediaQueryListEvent) {
  isMobile.value = e.matches
  drawerOpen.value = false
}
function onOutside(e: MouseEvent) {
  if (!(e.target as Element).closest('.user-menu')) menuOpen.value = false
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') menuOpen.value = drawerOpen.value = false
}
watch(() => route.fullPath, () => { menuOpen.value = drawerOpen.value = false })

onMounted(() => {
  check()
  mobileMq.addEventListener('change', onMqChange)
  document.addEventListener('click', onOutside)
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  mobileMq.removeEventListener('change', onMqChange)
  document.removeEventListener('click', onOutside)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div v-if="failed" class="admin-failed">
    <p>{{ tr('Não foi possível abrir a página.') }}</p>
    <UiButton variant="secondary" @click="check">{{ tr('Tentar novamente') }}</UiButton>
  </div>

  <div v-if="everUnlocked" v-show="adminUnlocked" class="app-layout">
    <header class="top-header">
      <button type="button" class="shell-icon-btn header-menu-btn" :aria-label="tr('Abrir menu')" :aria-expanded="drawerOpen" @click="drawerOpen = true">
        <ShellIcon name="menu" :size="20" />
      </button>
      <RouterLink to="/admin" class="header-brand" :aria-label="tr('Backoffice')">
        <AppLogo :size="28" class="header-brand-img" />
      </RouterLink>

      <div class="header-actions">
        <AdminBell />
        <div class="user-menu">
          <button type="button" class="user-trigger" :class="{ 'is-open': menuOpen }" :aria-expanded="menuOpen" aria-haspopup="menu" @click="menuOpen = !menuOpen">
            <UserAvatar :first-name="authStore.user?.firstName" :last-name="authStore.user?.lastName" :size="32" />
            <span class="user-name">{{ authStore.user?.firstName }}</span>
            <ShellIcon name="chevron-down" :size="16" class="user-chevron" />
          </button>
          <Transition name="dropdown">
            <div v-show="menuOpen" class="shell-menu user-dropdown" role="menu">
              <RouterLink :to="{ name: 'admin-conta' }" role="menuitem" class="shell-menu-item">
                <ShellIcon name="user" :size="16" />{{ tr('Conta') }}
              </RouterLink>
              <button v-if="adminCodeRequired" type="button" role="menuitem" class="shell-menu-item" @click="lock">
                <ShellIcon name="lock" :size="16" />{{ tr('Bloquear') }}
              </button>
              <div class="shell-menu-divider" />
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
              <button type="button" role="menuitem" class="shell-menu-item shell-menu-item--danger" @click="logout">
                <ShellIcon name="logout" :size="16" />{{ tr('Terminar sessão') }}
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <div class="content-row">
      <Transition name="backdrop">
        <div v-if="drawerOpen" class="drawer-backdrop" aria-hidden="true" @click="drawerOpen = false" />
      </Transition>
      <aside class="sidebar" :class="{ collapsed, open: drawerOpen }" :inert="isMobile && !drawerOpen">
        <div class="drawer-head">
          <AppLogo :size="28" :inverse="!themeStore.isDark" class="header-brand-img" />
          <button type="button" class="shell-icon-btn" :aria-label="tr('Fechar menu')" @click="drawerOpen = false">
            <ShellIcon name="x" :size="20" />
          </button>
        </div>
        <!-- No lugar do selo do plano das contas normais; recolhido não cabe -->
        <div v-if="!collapsed" class="sidebar-plan">
          <span class="sidebar-plan-badge">{{ tr('Backoffice') }}</span>
        </div>
        <nav class="sidebar-nav" :class="{ 'admin-nav': collapsed }" :aria-label="tr('Navegação principal')">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="{ name: item.name }"
            class="sidebar-link"
            :class="{ active: route.name === item.name }"
            :title="collapsed ? item.label : undefined"
          >
            <ShellIcon :name="item.icon" class="sidebar-icon" />
            <span class="sidebar-label">{{ item.label }}</span>
          </RouterLink>
        </nav>
        <div v-if="!isMobile" class="sidebar-foot">
          <button type="button" class="sidebar-collapse-btn" :aria-label="collapsed ? tr('Expandir menu') : tr('Recolher menu')" @click="toggleSidebar">
            <ShellIcon :name="collapsed ? 'panel-open' : 'panel-close'" :size="16" />
            <span class="sidebar-label">{{ tr('Recolher menu') }}</span>
          </button>
        </div>
      </aside>
      <main class="main-content">
        <div class="main-inner"><RouterView /></div>
      </main>
    </div>
  </div>

  <AdminGate v-if="allowed && !adminUnlocked" @logout="logout" />
</template>

<style scoped src="./layout.css"></style>
<style scoped>
.admin-nav {
  padding-top: var(--space-4);
}
.admin-failed {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-8);
  color: var(--color-text-muted);
}
</style>
