<script setup lang="ts">
import { tr } from '@/i18n'
import { computed } from 'vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import { health, healthFailed, healthRows, refreshHealth } from '@/api/adminHealth'
import type { HealthLevel } from '@/api/admin'

const rows = computed(() => (health.value ? healthRows(health.value) : []))
const badges: Record<HealthLevel, { tone: string; label: string }> = {
  ok: { tone: 'success', label: tr('Em ordem') },
  warning: { tone: 'warning', label: tr('Atenção') },
  error: { tone: 'danger', label: tr('Com falhas') },
}
</script>

<template>
  <UiCard :title="tr('Saúde do sistema')" :subtitle="tr('O que a app faz sozinha, em segundo plano')">
    <div v-if="healthFailed" class="failed">
      <span>{{ tr('Não foi possível verificar o estado do sistema.') }}</span>
      <UiButton variant="secondary" size="sm" @click="refreshHealth">{{ tr('Tentar novamente') }}</UiButton>
    </div>
    <UiSkeleton v-else-if="!health" height="200px" />
    <ul v-else class="rows">
      <li v-for="r in rows" :key="r.key">
        <div class="row-head">
          <span class="row-title">{{ r.title }}</span>
          <span class="ui-badge" :class="`ui-badge--${badges[r.level].tone}`">{{ badges[r.level].label }}</span>
        </div>
        <p class="row-summary">{{ r.summary }}</p>
        <p v-if="r.detail" class="row-detail">{{ r.detail }}</p>
        <p v-if="r.error && r.level !== 'ok'" class="row-error">{{ r.error }}</p>
      </li>
    </ul>
  </UiCard>
</template>

<style scoped>
.failed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-sm);
}
.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}
.rows li + li {
  margin-top: var(--space-4);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border-subtle);
}
.row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.row-title {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.row-summary,
.row-detail,
.row-error {
  margin: 2px 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
}
.row-detail {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.row-error {
  margin-top: var(--space-2);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
</style>
