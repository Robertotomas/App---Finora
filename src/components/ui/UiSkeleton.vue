<script setup lang="ts">
/**
 * Caixa cinza com brilho para um bloco que ainda está a carregar (gráfico, valor, linha).
 * Para páginas inteiras usar `PageSkeleton`. É decorativa: quem a usa anuncia o carregamento
 * (`role="status"` ou `aria-busy` no contentor).
 */
withDefaults(defineProps<{ width?: string; height?: string; radius?: string }>(), {
  width: '100%',
  height: '12px',
  radius: 'var(--radius-sm)',
})
</script>

<template>
  <span class="ui-skeleton" aria-hidden="true" :style="{ width, height, borderRadius: radius }" />
</template>

<style scoped>
.ui-skeleton {
  display: block;
  max-width: 100%;
  background: linear-gradient(
    90deg,
    var(--color-surface-muted) 0%,
    var(--color-surface-2) 50%,
    var(--color-surface-muted) 100%
  );
  background-size: 200% 100%;
  animation: ui-skeleton-shimmer 1.4s ease-in-out infinite;
}

@keyframes ui-skeleton-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
</style>
