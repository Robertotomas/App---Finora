<script setup lang="ts">
import { tr } from '@/i18n'
import { computed } from 'vue'
import { Bar, Line } from 'vue-chartjs'
import { BarElement, CategoryScale, Chart as ChartJS, Filler, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js'
import { baseScales, baseTooltip, crosshairPlugin, lineDataset, seriesColors, alpha } from '@/components/charts/chartTheme'
import { useChartTheme } from '@/components/charts/useChartTheme'

ChartJS.register(BarElement, CategoryScale, Filler, LinearScale, LineElement, PointElement, Tooltip)

/** Gráfico mensal do backoffice. Linha para acumulados, barras para quantidades de cada mês. */
const props = defineProps<{
  kind: 'line' | 'bar'
  labels: string[]
  series: { label: string; data: number[] }[]
  format: (value: number) => string
  /** Formato curto para o eixo (por defeito, o mesmo). */
  axisFormat?: (value: number) => string
  /** Contagens: o eixo só mostra números inteiros. */
  integer?: boolean
}>()

const { isDark } = useChartTheme()
const colors = computed(() => (void isDark.value, seriesColors()))
const chartKey = computed(() => `${isDark.value}-${props.labels.length}`)
const summary = computed(() =>
  props.labels.map((l, i) => `${l}: ${props.series.map((s) => `${s.label} ${props.format(s.data[i])}`).join(', ')}`).join('; '),
)

const lineData = computed(() => ({
  labels: props.labels,
  datasets: props.series.map((s, i) => ({
    ...lineDataset(colors.value[i], s.data, { label: s.label }),
    pointRadius: props.labels.length === 1 ? 4 : 0, // um só mês: sem ponto não se via nada
    pointBackgroundColor: colors.value[i],
  })),
}))
const barData = computed(() => ({
  labels: props.labels,
  datasets: props.series.map((s, i) => ({
    label: s.label,
    data: s.data,
    backgroundColor: colors.value[i],
    hoverBackgroundColor: alpha(colors.value[i], 0.85),
    borderRadius: 6,
    borderSkipped: 'bottom' as const,
    maxBarThickness: 28,
    categoryPercentage: 0.7,
    barPercentage: 0.88,
  })),
}))

const options = computed(() => {
  void isDark.value
  const scales = baseScales()
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 },
    layout: { padding: { top: 8, right: 4 } },
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...baseTooltip(),
        callbacks: {
          label: (ctx: { dataset: { label?: string }; raw: unknown }) => `${ctx.dataset.label}: ${props.format(Number(ctx.raw))}`,
        },
      },
    },
    scales: {
      x: scales.x,
      y: {
        ...scales.y,
        beginAtZero: true,
        suggestedMax: props.integer ? 4 : undefined,
        ticks: {
          ...scales.y.ticks,
          precision: props.integer ? 0 : undefined,
          callback: (v: number | string) => (props.axisFormat ?? props.format)(Number(v)),
        },
      },
    },
  }
})
</script>

<template>
  <div>
    <div v-if="series.length > 1" class="legend">
      <span v-for="(s, i) in series" :key="s.label" class="legend-item">
        <span class="legend-dot" :style="{ background: colors[i] }" />{{ s.label }}
      </span>
    </div>
    <div class="chart">
      <p v-if="!labels.length" class="empty">{{ tr('Sem dados para mostrar') }}</p>
      <Line v-else-if="kind === 'line'" :key="chartKey" :aria-label="summary" :data="lineData" :options="options" :plugins="[crosshairPlugin]" />
      <Bar v-else :key="`b-${chartKey}`" :aria-label="summary" :data="barData" :options="options" />
    </div>
  </div>
</template>

<style scoped>
.legend {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-4);
  margin-bottom: var(--space-2);
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
}
.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
}
.chart {
  position: relative;
  height: 240px;
}
.empty {
  margin: 0;
  padding-top: 100px;
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
