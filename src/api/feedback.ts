import api from './client'
import type { FeedbackTicket, FeedbackType } from '@/types/feedback'

export const feedbackApi = {
  getMine: () => api.get<FeedbackTicket[]>('/api/feedback'),

  create: (data: { type: FeedbackType; message: string; page: string; screenshot: Blob | null }) => {
    const form = new FormData()
    form.append('type', String(data.type))
    form.append('message', data.message)
    form.append('page', data.page)
    if (data.screenshot) form.append('screenshot', data.screenshot, 'captura.jpg')
    return api.post<{ ticket: FeedbackTicket; screenshotSaved: boolean }>('/api/feedback', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}
