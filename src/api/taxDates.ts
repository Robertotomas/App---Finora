import api from './client'
import type { TaxDate } from '@/types/taxDate'

export const taxDatesApi = {
  getAll: () => api.get<TaxDate[]>('/api/tax-dates'),
}
