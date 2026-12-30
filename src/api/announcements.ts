import api from './client'
import type { Announcement } from '@/types/announcement'

export const announcementsApi = {
  list: () => api.get<{ items: Announcement[]; unreadCount: number }>('/api/announcements'),
  markSeen: () => api.post('/api/announcements/seen'),
}

/** O servidor devolve caminhos relativos à API. */
export const announcementImageSrc = (path: string) => `${api.defaults.baseURL}${path}`
