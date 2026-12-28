import { tr } from '@/i18n'
export enum AccountType {
  Bank = 0,
  Cash = 1,
  CreditCard = 2,
  Savings = 3,
  Investment = 4,
  Other = 5
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  [AccountType.Bank]: tr('Banco'),
  [AccountType.Cash]: tr('Dinheiro'),
  [AccountType.CreditCard]: tr('Cartão de Crédito'),
  [AccountType.Savings]: tr('Poupança'),
  [AccountType.Investment]: tr('Investimento'),
  [AccountType.Other]: tr('Outro')
}

export interface Account {
  id: string
  name: string
  type: AccountType
  balance: number
  currency: string
  householdId: string
  /** No Free com várias contas, só a principal tem movimentos; as outras ficam false */
  isActiveForPlan?: boolean
  isArchived?: boolean
  archivedAt?: string
  /** Domínio da marca para o logo (ex.: "santander.pt"). */
  logoDomain?: string | null
}

export interface CreateAccountRequest {
  name: string
  type: AccountType
  balance: number
  currency: string
  logoDomain?: string | null
}

export interface UpdateAccountRequest {
  name: string
  type: AccountType
  balance: number
  currency: string
  logoDomain?: string | null
}

/** Ícone (path SVG, viewBox 24, traço) por tipo de conta — usado quando não há logo da marca.
    O cartão de crédito tem desenho próprio (ver `AccountLogo`). */
const ACCOUNT_TYPE_ICON_PATHS: Record<number, string> = {
  [AccountType.Bank]: 'M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3',
  [AccountType.Cash]: 'M2 6h20v12H2zM12 12a2 2 0 100-4 2 2 0 000 4z',
  [AccountType.Savings]: 'M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-0.5 2-2 2-3.5V8c0-1-1-3-1-3z',
  [AccountType.Investment]: 'M22 12h-4l-3 9L9 3l-3 9H2',
  [AccountType.Other]: 'M12 2a10 10 0 100 20 10 10 0 000-20zM12 6v6l4 2',
}

export function accountTypeIconPath(type: AccountType): string {
  return ACCOUNT_TYPE_ICON_PATHS[type] || ACCOUNT_TYPE_ICON_PATHS[AccountType.Other]
}
