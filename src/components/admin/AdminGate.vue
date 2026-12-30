<script setup lang="ts">
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import AppLogo from '@/components/AppLogo.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { adminApi, apiErrorMessage } from '@/api/admin'

/** Ecrã do código. Tapa o backoffice sem o desmontar: o texto a meio não se perde se a sessão expirar. */
const emit = defineEmits<{ logout: [] }>()

const panel = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
useDialogFocus(panel)
onMounted(() => input.value?.focus())

const code = ref('')
const error = ref('')
const checking = ref(false)

async function unlock() {
  if (checking.value) return
  error.value = ''
  checking.value = true
  try {
    await adminApi.openSession(code.value.replace(/\s/g, ''))
  } catch (e) {
    error.value = apiErrorMessage(e, tr('Não foi possível verificar o código. Tente novamente.'))
  } finally {
    code.value = ''
    checking.value = false
  }
}
</script>

<template>
  <!-- Esc fica aqui: não pode fechar um formulário escondido por baixo -->
  <div class="gate" @keydown.esc.stop>
    <form ref="panel" class="gate-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="gate-title" @submit.prevent="unlock">
      <AppLogo :size="32" />
      <div>
        <h1 id="gate-title" class="gate-title">{{ tr('Confirme que é você') }}</h1>
        <p class="gate-text">{{ tr('Escreva o código de 6 dígitos da sua app de autenticação.') }}</p>
      </div>
      <input
        ref="input"
        v-model="code"
        class="gate-code"
        :class="{ 'gate-code--error': error }"
        :aria-label="tr('Código')"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="7"
        required
      />
      <p v-if="error" class="gate-error" role="alert">{{ error }}</p>
      <UiButton type="submit" block :loading="checking">{{ tr('Entrar') }}</UiButton>
      <UiButton variant="ghost" block @click="emit('logout')">{{ tr('Terminar sessão') }}</UiButton>
    </form>
  </div>
</template>

<style scoped>
.gate {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-bg);
}
.gate-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: 380px;
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.gate-card:focus {
  outline: none;
}
.gate-title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.gate-text {
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-text-muted);
}
.gate-code {
  width: 100%;
  height: 48px;
  box-sizing: border-box;
  border: 1px solid var(--color-control-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text-strong);
  font-family: var(--font-mono);
  font-size: var(--text-xl);
  letter-spacing: 0.3em;
  text-align: center;
}
.gate-code:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring-input);
}
.gate-code--error {
  border-color: var(--color-danger);
}
.gate-error {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-danger);
}
</style>
