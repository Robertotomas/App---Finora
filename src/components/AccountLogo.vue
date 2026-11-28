<script setup lang="ts">
import { computed } from 'vue'
import BrandLogo from './BrandLogo.vue'
import { AccountType, accountTypeIconPath } from '@/types/account'

/**
 * Logo de uma conta em tamanho pequeno (seletores de conta nos modais de movimento/recorrente).
 * Mesma regra dos cartões de Contas: logo da marca (`logoDomain` ou `findBrand(name)`) e,
 * sem logo, ícone por tipo de conta.
 */
const props = withDefaults(
  defineProps<{
    name: string
    logoDomain?: string | null
    type?: AccountType | null
    size?: number
  }>(),
  { logoDomain: null, type: null, size: 20 },
)

const isCreditCard = computed(() => Number(props.type) === AccountType.CreditCard)
const iconSize = computed(() => Math.round(props.size * 0.62))
</script>

<template>
  <BrandLogo :name="name" :domain="logoDomain" :size="size" class="account-logo">
    <template #fallback>
      <span class="account-logo-icon" :style="{ width: `${size}px`, height: `${size}px` }">
        <svg v-if="isCreditCard" xmlns="http://www.w3.org/2000/svg" :width="iconSize" :height="iconSize" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
        <svg v-else xmlns="http://www.w3.org/2000/svg" :width="iconSize" :height="iconSize" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="accountTypeIconPath(type ?? AccountType.Other)"/></svg>
      </span>
    </template>
  </BrandLogo>
</template>

<style scoped>
.account-logo {
  border-radius: 6px;
  border: 1px solid var(--color-border-subtle);
  overflow: hidden;
}
.account-logo-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-surface-muted);
  color: var(--color-text-muted);
}
</style>
