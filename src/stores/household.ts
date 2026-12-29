import { tr } from '@/i18n'
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { householdApi } from '@/api/household'
import { useAuthStore } from '@/stores/auth'
import { useNotificationStore } from '@/stores/notifications'
import { userFromProfileResponse } from '@/types/auth'
import { householdDisplayName } from '@/utils/householdName'
import type { Household, HouseholdMember, HouseholdType } from '@/types/household'

export const useHouseholdStore = defineStore('household', () => {
  const household = ref<Household | null>(null)
  const members = ref<HouseholdMember[]>([])
  const membersLoading = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const isIndividual = computed(() => household.value?.type === 0)
  const isCouple = computed(() => household.value?.type === 1)
  const displayName = computed(() => householdDisplayName(household.value?.name, members.value))
  const hasPartnerLeftNotice = computed(
    () => !!household.value?.partnerLeftNoticeAtUtc,
  )

  // Deduplica pedidos concorrentes (o layout e a página pedem o agregado ao mesmo tempo ao abrir a app).
  let inFlight: ReturnType<typeof loadHousehold> | null = null
  function fetchHousehold() {
    inFlight ??= loadHousehold().finally(() => { inFlight = null })
    return inFlight
  }

  async function loadHousehold() {
    loading.value = true
    error.value = null
    try {
      const { data } = await householdApi.getMyHousehold()
      household.value = {
        id: data.id,
        type: data.type,
        name: data.name,
        primaryAccountId: data.primaryAccountId ?? undefined,
        partnerLeftNoticeAtUtc: data.partnerLeftNoticeAtUtc ?? undefined,
      }
      await fetchMembers()
      return data
    } catch (e: unknown) {
      const err = e as { response?: { status: number } }
      if (err.response?.status === 404) {
        household.value = null
        members.value = []
      } else {
        error.value = tr('Erro ao carregar household.')
      }
      throw e
    } finally {
      loading.value = false
    }
  }

  async function fetchMembers() {
    if (!household.value) {
      members.value = []
      return
    }
    membersLoading.value = true
    try {
      const { data } = await householdApi.getMembers()
      members.value = Array.isArray(data) ? data : []
    } catch {
      members.value = []
    } finally {
      membersLoading.value = false
    }
  }

  async function dismissPartnerLeftNotice() {
    loading.value = true
    error.value = null
    try {
      const { data } = await householdApi.dismissPartnerLeftNotice()
      household.value = {
        id: data.id,
        type: data.type,
        name: data.name,
        primaryAccountId: data.primaryAccountId ?? undefined,
        partnerLeftNoticeAtUtc: data.partnerLeftNoticeAtUtc ?? undefined,
      }
      return data
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? tr('Não foi possível atualizar.')
      throw e
    } finally {
      loading.value = false
    }
  }

  async function resetFinancialData(confirmPhrase: string) {
    loading.value = true
    error.value = null
    try {
      const { data } = await householdApi.resetFinancialData(confirmPhrase)
      household.value = {
        id: data.id,
        type: data.type,
        name: data.name,
        primaryAccountId: data.primaryAccountId ?? undefined,
        partnerLeftNoticeAtUtc: data.partnerLeftNoticeAtUtc ?? undefined,
      }
      return data
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? tr('Não foi possível limpar os dados.')
      throw e
    } finally {
      loading.value = false
    }
  }

  async function leaveCoupleHousehold() {
    const authStore = useAuthStore()
    loading.value = true
    error.value = null
    try {
      const { data } = await householdApi.leaveCouple()
      authStore.setAuth(data.accessToken, userFromProfileResponse(data.user))
      await loadHousehold() // sem deduplicar: um pedido anterior à saída traria o agregado antigo
      useNotificationStore().fetchUnreadCount()
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } }
      error.value = err.response?.data?.message ?? tr('Não foi possível sair do agregado.')
      throw e
    } finally {
      loading.value = false
    }
  }

  async function updateHousehold(type: HouseholdType, name: string) {
    if (!household.value) return
    loading.value = true
    error.value = null
    try {
      const { data } = await householdApi.update(household.value.id, { type, name })
      household.value = data
      return data
    } catch (e: unknown) {
      error.value = tr('Erro ao atualizar household.')
      throw e
    } finally {
      loading.value = false
    }
  }

  function clearHousehold() {
    household.value = null
    members.value = []
    error.value = null
  }

  return {
    household,
    members,
    membersLoading,
    loading,
    error,
    isIndividual,
    isCouple,
    displayName,
    hasPartnerLeftNotice,
    fetchHousehold,
    fetchMembers,
    dismissPartnerLeftNotice,
    resetFinancialData,
    leaveCoupleHousehold,
    updateHousehold,
    clearHousehold,
  }
})
