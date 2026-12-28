import { tr } from '@/i18n'
export enum TransactionType {
  Income = 0,
  Expense = 1,
  Transfer = 2
}

export enum TransactionEntityType {
  Entity = 0,
  Person = 1
}

export enum TransactionCategory {
  // ── Rendimentos (receita) ──
  Salary = 0,
  Investments = 1,
  PurchaseRefunds = 2,
  TaxRefund = 3,
  BenefitsPensions = 4,
  SelfEmployment = 5,
  OtherIncome = 9,
  // ── Alimentação ──
  Groceries = 10,
  Restaurants = 11,
  Cafes = 12,
  // ── Habitação ──
  Rent = 20,
  HouseholdBills = 21,
  // ── Transportes ──
  Fuel = 30,
  PublicTransport = 31,
  Parking = 32,
  CarMaintenance = 33,
  TaxiRideshare = 34,
  // ── Saúde ──
  Pharmacy = 40,
  Health = 41,
  GymSports = 42,
  // ── Lazer ──
  PersonalCare = 50,
  Gifts = 51,
  Leisure = 52,
  Travel = 53,
  Donations = 54,
  Pets = 55,
  Subscriptions = 56,
  // ── Compras ──
  Shopping = 60,
  Clothing = 61,
  HomeFurniture = 62,
  Electronics = 63,
  CreditCard = 64,
  // ── Educação e família ──
  Education = 70,
  Childcare = 71,
  // ── Encargos ──
  Taxes = 80,
  FeesCommissions = 81,
  ProfessionalServices = 82,
  Insurance = 83,
  // ── Outros (despesa) ──
  OtherExpense = 98,
  // ── Transferência ──
  Transfer = 100
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  [TransactionType.Income]: tr('Receita'),
  [TransactionType.Expense]: tr('Despesa'),
  [TransactionType.Transfer]: tr('Transferência')
}

export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> = {
  [TransactionCategory.Salary]: tr('Salário'),
  [TransactionCategory.Investments]: tr('Investimentos'),
  [TransactionCategory.PurchaseRefunds]: tr('Reembolsos de compras'),
  [TransactionCategory.TaxRefund]: tr('Reembolso de impostos'),
  [TransactionCategory.BenefitsPensions]: tr('Subsídios e pensões'),
  [TransactionCategory.SelfEmployment]: tr('Rendimento independente'),
  [TransactionCategory.OtherIncome]: tr('Outros rendimentos'),
  [TransactionCategory.Groceries]: tr('Supermercado'),
  [TransactionCategory.Restaurants]: tr('Restaurantes'),
  [TransactionCategory.Cafes]: tr('Cafés'),
  [TransactionCategory.Rent]: tr('Renda'),
  [TransactionCategory.HouseholdBills]: tr('Contas da casa'),
  [TransactionCategory.Fuel]: tr('Combustível'),
  [TransactionCategory.PublicTransport]: tr('Transportes públicos'),
  [TransactionCategory.Parking]: tr('Estacionamento'),
  [TransactionCategory.CarMaintenance]: tr('Manutenção auto'),
  [TransactionCategory.TaxiRideshare]: tr('Táxis e TVDE'),
  [TransactionCategory.Pharmacy]: tr('Farmácia'),
  [TransactionCategory.Health]: tr('Saúde'),
  [TransactionCategory.GymSports]: tr('Ginásio e desporto'),
  [TransactionCategory.PersonalCare]: tr('Cuidados pessoais'),
  [TransactionCategory.Gifts]: tr('Prendas'),
  [TransactionCategory.Leisure]: tr('Lazer'),
  [TransactionCategory.Travel]: tr('Viagens'),
  [TransactionCategory.Donations]: tr('Donativos'),
  [TransactionCategory.Pets]: tr('Animais de estimação'),
  [TransactionCategory.Subscriptions]: tr('Subscrições'),
  [TransactionCategory.Shopping]: tr('Compras'),
  [TransactionCategory.Clothing]: tr('Roupa e calçado'),
  [TransactionCategory.HomeFurniture]: tr('Casa e mobiliário'),
  [TransactionCategory.Electronics]: tr('Eletrónica e tecnologia'),
  [TransactionCategory.CreditCard]: tr('Cartão de crédito'),
  [TransactionCategory.Education]: tr('Educação'),
  [TransactionCategory.Childcare]: tr('Cuidados infantis'),
  [TransactionCategory.Taxes]: tr('Impostos'),
  [TransactionCategory.FeesCommissions]: tr('Taxas e comissões'),
  [TransactionCategory.ProfessionalServices]: tr('Serviços profissionais'),
  [TransactionCategory.Insurance]: tr('Seguros'),
  [TransactionCategory.OtherExpense]: tr('Outras despesas'),
  [TransactionCategory.Transfer]: tr('Transferências')
}

export interface TransactionSplit {
  userId: string
  percentage: number
}

export interface Transaction {
  id: string
  accountId: string
  householdId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  date: string
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  splits: TransactionSplit[]
}

export interface CreateTransactionRequest {
  accountId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  date: string
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  splits?: TransactionSplitInput[]
}

export interface UpdateTransactionRequest {
  accountId: string
  type: TransactionType
  category: TransactionCategory
  amount: number
  date: string
  description?: string
  entityType?: TransactionEntityType
  entityName?: string | null
  destinationAccountId?: string
  splits?: TransactionSplitInput[]
}

export interface TransactionSplitInput {
  userId: string
  percentage: number
}
