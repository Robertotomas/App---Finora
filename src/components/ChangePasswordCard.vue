<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import { isPasswordValid, passwordRules } from '@/utils/passwordRules'
import PasswordInput from '@/components/PasswordInput.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'

/** Mudar a palavra-passe com sessão iniciada (Perfil). Fechado por defeito: um botão abre o formulário. */
const authStore = useAuthStore()
const toast = useToast()

const open = ref(false)
const current = ref('')
const next = ref('')
const confirm = ref('')
const saving = ref(false)
const error = ref('')

const rules = computed(() => passwordRules(next.value))
const matches = computed(() => confirm.value === next.value)
const canSubmit = computed(() => !!current.value && isPasswordValid(next.value) && matches.value)

function close() {
  open.value = false
  current.value = next.value = confirm.value = error.value = ''
}

async function submit() {
  if (!canSubmit.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    await authStore.changePassword(current.value, next.value)
    close()
    toast.success(tr('Palavra-passe alterada'))
  } catch (e: unknown) {
    const err = e as { rateLimitMessage?: string; response?: { data?: { message?: string; errors?: Record<string, string[]> } } }
    const data = err.response?.data
    error.value =
      err.rateLimitMessage ||
      (data?.errors ? Object.values(data.errors).flat().join(' ') : data?.message) ||
      tr('Não foi possível alterar a palavra-passe. Tente novamente.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiCard :title="tr('Palavra-passe')" :subtitle="tr('Ao alterá-la, a sessão termina nos outros dispositivos.')">
    <template v-if="!open" #actions>
      <UiButton variant="secondary" @click="open = true">{{ tr('Alterar palavra-passe') }}</UiButton>
    </template>

    <form v-if="open" class="cp-form" @submit.prevent="submit">
      <!-- Para o gestor de palavras-passe saber de que conta se trata -->
      <input class="sr-only" type="text" autocomplete="username" :value="authStore.user?.email" tabindex="-1" aria-hidden="true" readonly />

      <div v-if="error" class="cp-error" role="alert">{{ error }}</div>

      <div class="cp-field">
        <label for="cp-current">{{ tr('Palavra-passe atual') }}</label>
        <PasswordInput id="cp-current" v-model="current" autocomplete="current-password" />
      </div>
      <div class="cp-field">
        <label for="cp-new">{{ tr('Nova palavra-passe') }}</label>
        <PasswordInput id="cp-new" v-model="next" autocomplete="new-password" describedby="cp-rules" />
        <ul id="cp-rules" class="pw-rules">
          <li :class="{ ok: rules.minLength }">{{ tr('Mínimo 8 caracteres') }}</li>
          <li :class="{ ok: rules.hasUpper }">{{ tr('Uma letra maiúscula') }}</li>
          <li :class="{ ok: rules.hasLower }">{{ tr('Uma letra minúscula') }}</li>
          <li :class="{ ok: rules.hasNumber }">{{ tr('Um número') }}</li>
        </ul>
      </div>
      <div class="cp-field">
        <label for="cp-confirm">{{ tr('Confirmar palavra-passe') }}</label>
        <PasswordInput id="cp-confirm" v-model="confirm" autocomplete="new-password" describedby="cp-mismatch" />
        <p id="cp-mismatch" class="cp-mismatch" role="status">{{ confirm && !matches ? tr('As palavras-passe não coincidem.') : '' }}</p>
      </div>

      <div class="cp-actions">
        <UiButton variant="secondary" :disabled="saving" @click="close">{{ tr('Cancelar') }}</UiButton>
        <UiButton type="submit" :loading="saving" :disabled="!canSubmit">{{ tr('Guardar palavra-passe') }}</UiButton>
      </div>
    </form>
  </UiCard>
</template>

<style scoped>
.cp-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 420px;
}
.cp-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cp-field label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.cp-field :deep(.pw-wrap input) {
  width: 100%;
  height: 40px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-control-border);
  border-radius: var(--radius-sm);
  font-size: var(--text-base);
  background: var(--color-surface);
}
.cp-field :deep(.pw-wrap input:focus) {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--focus-ring-input);
}
.cp-mismatch {
  margin: 0;
  font-size: var(--text-xs);
  color: var(--color-danger);
}
.cp-mismatch:empty {
  display: none;
}
.cp-error {
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-danger-border);
  border-radius: var(--radius-sm);
  background: var(--color-danger-soft);
  color: var(--color-danger);
  font-size: var(--text-sm);
}
.cp-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
