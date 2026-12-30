<script setup lang="ts">
import { tr } from '@/i18n'
import ChangePasswordCard from '@/components/ChangePasswordCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <div class="account">
    <PageHeader :title="tr('Conta')" :subtitle="authStore.user?.email" />
    <ChangePasswordCard />
  </div>
</template>

<style scoped>
.account {
  max-width: var(--page-max-narrow);
}
</style>
