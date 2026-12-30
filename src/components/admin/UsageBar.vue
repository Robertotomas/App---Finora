<script setup lang="ts">
import { computed } from 'vue'

/** Barra "usado de um total". Fica âmbar a partir de 75% e vermelha a partir de 90%, se `warn`. */
const props = defineProps<{ label: string; value: string; ratio: number; warn?: boolean }>()
const pct = computed(() => Math.min(100, Math.max(0, props.ratio * 100)))
const tone = computed(() => (!props.warn || pct.value < 75 ? '' : pct.value < 90 ? 'fill--warning' : 'fill--danger'))
</script>

<template>
  <div>
    <div class="row"><span>{{ label }}</span><span class="value">{{ value }}</span></div>
    <div class="track" aria-hidden="true"><div v-if="pct > 0" class="fill" :class="tone" :style="{ width: `${pct}%` }" /></div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: 6px;
  font-size: var(--text-sm);
  color: var(--color-text-secondary);
}
.value {
  font-weight: var(--weight-semibold);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
}
.track {
  height: 8px;
  overflow: hidden;
  border-radius: var(--radius-full);
  background: var(--color-surface-muted);
}
.fill {
  height: 100%;
  min-width: 2px;
  border-radius: var(--radius-full);
  background: var(--color-primary);
}
.fill--warning {
  background: var(--color-warning);
}
.fill--danger {
  background: var(--color-danger);
}
</style>
