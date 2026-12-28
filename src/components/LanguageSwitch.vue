<script setup lang="ts">
/** Seletor PT/EN. Mudar de idioma recarrega a página (ver src/i18n). */
import SegmentedControl from './ui/SegmentedControl.vue'
import { lang, tr, type Lang } from '@/i18n'
import { useAuthStore } from '@/stores/auth'

defineProps<{ size?: 'sm' | 'md' }>()

const authStore = useAuthStore()
const options: { value: Lang; label: string }[] = [
  { value: 'pt', label: 'PT' },
  { value: 'en', label: 'EN' }
]
</script>

<template>
  <SegmentedControl
    :model-value="lang"
    :options="options"
    :size="size ?? 'sm'"
    :aria-label="tr('Idioma')"
    @update:model-value="authStore.setLanguage"
  />
</template>
