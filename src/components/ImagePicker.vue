<script setup lang="ts">
import { tr } from '@/i18n'
import { onBeforeUnmount, ref, watch } from 'vue'
import UiButton from '@/components/ui/UiButton.vue'
import { prepareImage } from '@/utils/imageUpload'

/** Escolha de uma imagem opcional, com miniatura. O valor já vem reduzido e em JPEG. */
const props = defineProps<{ modelValue: Blob | null; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: Blob | null] }>()

const input = ref<HTMLInputElement | null>(null)
const url = ref('')
const error = ref('')

watch(
  () => props.modelValue,
  (blob) => {
    URL.revokeObjectURL(url.value)
    url.value = blob ? URL.createObjectURL(blob) : ''
  },
  { immediate: true },
)
onBeforeUnmount(() => URL.revokeObjectURL(url.value))

async function onFile(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = '' // permite escolher o mesmo ficheiro outra vez
  if (!file) return
  error.value = ''
  try {
    emit('update:modelValue', await prepareImage(file))
  } catch {
    error.value = tr('Não foi possível ler esta imagem.')
  }
}
</script>

<template>
  <div class="picker">
    <input ref="input" type="file" accept="image/*" class="sr-only" tabindex="-1" :aria-label="label" @change="onFile" />
    <img v-if="url" :src="url" :alt="label" class="picker-img" />
    <div class="picker-actions">
      <UiButton variant="secondary" size="sm" @click="input?.click()">{{ url ? tr('Trocar imagem') : label }}</UiButton>
      <UiButton v-if="url" variant="ghost" size="sm" @click="emit('update:modelValue', null)">{{ tr('Retirar imagem') }}</UiButton>
    </div>
    <span v-if="error" class="error-text" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.picker {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}
.picker-img {
  max-width: 100%;
  max-height: 160px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
.picker-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
