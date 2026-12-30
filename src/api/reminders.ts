import api from './client'
import type { Reminder, SaveReminderRequest } from '@/types/reminder'

export const remindersApi = {
  getAll: () => api.get<Reminder[]>('/api/reminders'),
  create: (data: SaveReminderRequest) => api.post<Reminder>('/api/reminders', data),
  update: (id: string, data: SaveReminderRequest) => api.put<Reminder>(`/api/reminders/${id}`, data),
  delete: (id: string) => api.delete(`/api/reminders/${id}`),
}
