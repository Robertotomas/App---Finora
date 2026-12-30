import { tr } from '@/i18n'
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'entrar',
      component: () => import('@/views/LoginView.vue'),
      meta: { requiresAuth: false, guestOnly: true },
    },
    {
      path: '/register',
      name: 'registar',
      component: () => import('@/views/RegisterView.vue'),
      meta: { requiresAuth: false, guestOnly: true },
    },
    {
      path: '/reset-password',
      name: 'redefinir-password',
      component: () => import('@/views/ResetPasswordView.vue'),
      meta: { requiresAuth: false },
    },
    {
      path: '/confirm-email',
      name: 'confirmar-email',
      component: () => import('@/views/ConfirmEmailView.vue'),
      meta: { requiresAuth: false },
    },
    {
      path: '/subscription',
      name: 'subscricao',
      component: () => import('@/views/SubscriptionView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      children: [
        {
          path: 'overview',
          name: 'inicio',
          component: () => import('@/views/DashboardView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'calendar',
          name: 'calendario',
          component: () => import('@/views/CalendarView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'monthly-plan',
          name: 'plano-mensal',
          component: () => import('@/views/MonthlyFinanceView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'household',
          name: 'agregado',
          component: () => import('@/views/HouseholdSettingsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'accounts',
          name: 'contas',
          component: () => import('@/views/AccountsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'assets',
          name: 'bens-valores',
          component: () => import('@/views/AssetsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'assets/:id',
          name: 'bem-detalhe',
          component: () => import('@/views/AssetDetailView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'investments',
          name: 'investimentos',
          component: () => import('@/views/InvestmentsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'investments/:id',
          name: 'investimento-detalhe',
          component: () => import('@/views/InvestmentDetailView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'transactions',
          name: 'movimentos',
          component: () => import('@/views/TransactionsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'goals',
          name: 'objetivos',
          component: () => import('@/views/ObjectivesView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'reports',
          name: 'relatorios',
          component: () => import('@/views/ReportsView.vue'),
          meta: { requiresAuth: true },
        },
        {
          path: 'profile',
          name: 'perfil',
          component: () => import('@/views/ProfileView.vue'),
          meta: { requiresAuth: true },
        },
      ],
    },
    {
      // Backoffice: layout próprio. A conta de administração só vê isto; as outras nunca cá chegam (ver o guard).
      path: '/admin',
      component: () => import('@/layouts/AdminLayout.vue'),
      meta: { requiresAuth: true, admin: true },
      children: [
        // Os emails de pedidos novos apontam para /admin?ticket=<id>
        { path: '', redirect: (to) => ({ name: to.query.ticket ? 'admin-feedback' : 'admin-dashboard', query: to.query }) },
        {
          path: 'dashboard',
          name: 'admin-dashboard',
          component: () => import('@/views/admin/AdminDashboardView.vue'),
        },
        {
          path: 'feedback',
          name: 'admin-feedback',
          component: () => import('@/views/admin/AdminFeedbackView.vue'),
        },
        {
          path: 'announcements',
          name: 'admin-novidades',
          component: () => import('@/views/admin/AdminAnnouncementsView.vue'),
        },
        {
          path: 'tax-dates',
          name: 'admin-datas-fiscais',
          component: () => import('@/views/admin/AdminTaxDatesView.vue'),
        },
        {
          path: 'account',
          name: 'admin-conta',
          component: () => import('@/views/admin/AdminAccountView.vue'),
        },
      ],
    },
  ],
})

router.beforeEach(async (to, _from, next) => {
  const authStore = useAuthStore()
  authStore.loadFromStorage()

  const isAuthenticated = authStore.isAuthenticated

  // Só decide que interface se mostra: os dados do backoffice são protegidos pelo servidor.
  const isAdmin = isAuthenticated && authStore.user?.isAdmin === true
  if (isAdmin && !to.meta.admin && (to.meta.requiresAuth || to.meta.guestOnly || to.path === '/')) {
    next({ name: 'admin-dashboard' })
    return
  }
  if (to.meta.admin && isAuthenticated && !isAdmin) {
    next({ name: 'inicio' })
    return
  }

  // Landing "/" não deve existir: encaminha sempre para o destino correto.
  if (to.path === '/') {
    if (isAuthenticated) next({ name: 'inicio' })
    else next({ name: 'entrar' })
    return
  }

  if (to.meta.requiresAuth && !isAuthenticated) {
    next({ name: 'entrar', query: { redirect: to.fullPath } })
    return
  }
  if (to.meta.guestOnly && isAuthenticated) {
    next({ name: 'inicio' })
    return
  }

  next()
})

/** Título do separador por rota → "<Página> | FinoraFlow". */
const ROUTE_TITLES: Record<string, string> = {
  entrar: tr('Entrar'),
  registar: tr('Registar'),
  'redefinir-password': tr('Redefinir palavra-passe'),
  'confirmar-email': tr('Confirmar email'),
  subscricao: tr('Subscrição'),
  inicio: tr('Visão Geral'),
  calendario: tr('Calendário'),
  'plano-mensal': tr('Plano Mensal'),
  agregado: tr('Agregado'),
  contas: tr('Contas'),
  'bens-valores': tr('Bens e Valores'),
  'bem-detalhe': tr('Bens e Valores'),
  investimentos: tr('Investimentos'),
  'investimento-detalhe': tr('Investimentos'),
  movimentos: tr('Movimentos'),
  objetivos: tr('Objetivos'),
  relatorios: tr('Relatórios'),
  perfil: tr('Perfil'),
  'admin-dashboard': tr('Dashboard'),
  'admin-feedback': tr('Feedback'),
  'admin-novidades': tr('Novidades'),
  'admin-datas-fiscais': tr('Datas fiscais'),
  'admin-conta': tr('Conta'),
}

router.afterEach((to) => {
  let title = typeof to.name === 'string' ? ROUTE_TITLES[to.name] : undefined
  // Movimentos: distingue a tab (Resumo / Movimentos / Recorrentes) pelo ?tab=
  if (to.name === 'movimentos') {
    const tab = to.query.tab
    title = tab === 'recurring' ? tr('Recorrentes') : tab === 'movements' ? tr('Movimentos') : tr('Resumo')
  }
  document.title = title ? `${title} | FinoraFlow` : 'FinoraFlow'
})

export default router
