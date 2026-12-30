<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
import { computed, ref } from 'vue'
import UsageBar from '@/components/admin/UsageBar.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { formatPct } from '@/components/charts/chartTheme'
import type { AdminFunnel } from '@/api/admin'

/** Quantos dos registados num período chegaram a cada etapa, até ao plano pago. */
const props = defineProps<{ funnel: AdminFunnel[] }>()

const days = ref(0)
const periods = [
  { value: 30, label: tr('30 dias') },
  { value: 90, label: tr('90 dias') },
  { value: 0, label: tr('Tudo') },
]
const current = computed(() => props.funnel.find((f) => f.days === days.value))
const steps = computed(() => {
  const f = current.value
  if (!f?.registered) return []
  return [
    [tr('Registo'), f.registered],
    [tr('Email confirmado'), f.confirmed],
    [tr('Primeira conta criada'), f.withAccount],
    [tr('Primeiro movimento'), f.withTransaction],
    [tr('Plano pago'), f.paid],
  ].map(([label, n]) => ({ label: label as string, n: n as number, ratio: (n as number) / f.registered }))
})
/** Passagem entre duas etapas seguidas onde se perdem mais pessoas. */
const worst = computed(() => {
  const drops = steps.value.slice(1).map((s, i) => ({ from: steps.value[i].label, to: s.label, lost: steps.value[i].n - s.n }))
  const max = drops.reduce((a, b) => (b.lost > a.lost ? b : a), { from: '', to: '', lost: 0 })
  return max.lost > 0 ? max : null
})
</script>

<template>
  <UiCard :title="tr('Do registo ao plano pago')" :subtitle="tr('Até onde chegou quem se registou, sem parceiros convidados')">
    <template #actions><SegmentedControl v-model="days" size="sm" :options="periods" :aria-label="tr('Data do registo')" /></template>
    <EmptyState v-if="!steps.length" compact :title="tr('Ninguém se registou neste período')" />
    <template v-else>
      <div class="steps">
        <UsageBar v-for="s in steps" :key="s.label" :label="s.label" :ratio="s.ratio" :value="`${s.n.toLocaleString(LOCALE)} · ${formatPct(s.ratio * 100, 0)}`" />
      </div>
      <p v-if="worst" class="worst">{{ tr('Maior perda: entre «{0}» e «{1}» (menos {2}).', [worst.from, worst.to, worst.lost.toLocaleString(LOCALE)]) }}</p>
    </template>
  </UiCard>
</template>

<style scoped>
.steps {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.worst {
  margin: var(--space-5) 0 0;
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
}
</style>
