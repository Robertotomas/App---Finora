import { ref } from 'vue'
import { adminApi } from './admin'
import type { AdminFeedbackTicket } from '@/types/feedback'

/** Pedidos ainda por tratar (estado "Novo"), para o sino do backoffice. Partilhado com a página de feedback. */
export const inboxCount = ref(0)
export const inboxItems = ref<AdminFeedbackTicket[]>([])

export async function refreshInbox() {
  try {
    const data = await adminApi.getInbox()
    inboxCount.value = data.count
    inboxItems.value = data.items
  } catch {
    // fica o último valor conhecido; tenta outra vez no próximo ciclo
  }
}
