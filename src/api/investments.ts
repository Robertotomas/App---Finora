import api from './client'
import type {
  InvestmentHolding,
  InvestmentHistory,
  InstrumentPriceHistory,
  InvestmentImportResult,
  InvestmentDeposits,
  BrokerTrade,
  BrokerDeposit,
  BrokerDividend,
  BrokerCashMovement,
  InvestmentDividends,
  SaveDividendRequest,
  InvestmentSettings,
  EarningsEvent,
  InstrumentSearchResult,
  AddTransactionRequest,
  UpdateTransactionRequest,
  AddDepositRequest,
} from '@/types/investment'
import type { BrokerFxSample } from '@/utils/brokerImport'

/** Intervalo opcional para as séries (yyyy-MM-dd). Vazio = desde a 1ª compra / até hoje. */
export interface HistoryRange {
  from?: string
  to?: string
}

export const investmentsApi = {
  getAll: () => api.get<InvestmentHolding[]>('/api/investments'),

  getById: (id: string) => api.get<InvestmentHolding>(`/api/investments/${id}`),

  delete: (id: string) => api.delete(`/api/investments/${id}`),

  addTransaction: (data: AddTransactionRequest) =>
    api.post<InvestmentHolding>('/api/investments/transactions', data),

  updateTransaction: (txId: string, data: UpdateTransactionRequest) =>
    api.put<InvestmentHolding>(`/api/investments/transactions/${txId}`, data),

  // Devolve a posição atualizada (200) ou vazio (204) se a posição ficou sem transações.
  deleteTransaction: (txId: string) =>
    api.delete<InvestmentHolding | ''>(`/api/investments/transactions/${txId}`),

  search: (q: string) =>
    api.get<InstrumentSearchResult[]>('/api/investments/search', { params: { q } }),

  refresh: () => api.post<InvestmentHolding[]>('/api/investments/refresh'),

  history: (range: HistoryRange = {}) =>
    api.get<InvestmentHistory>('/api/investments/history', {
      params: { from: range.from || undefined, to: range.to || undefined },
    }),

  holdingHistory: (id: string, range: HistoryRange = {}) =>
    api.get<InvestmentHistory>(`/api/investments/${id}/history`, {
      params: { from: range.from || undefined, to: range.to || undefined },
    }),

  // Importa transações já parseadas no cliente (Excel/CSV). dryRun=true → só pré-visualização.
  import: (
    items: BrokerTrade[],
    hasUnparsedRows: boolean,
    dryRun: boolean,
    deposits: BrokerDeposit[] = [],
    dividends: BrokerDividend[] = [],
    fxSamples: BrokerFxSample[] = [],
    cashMovements: BrokerCashMovement[] = [],
  ) =>
    api.post<InvestmentImportResult>(
      '/api/investments/import',
      // fxSamples só interessam ao dry-run (estimativa da taxa de conversão).
      { items, deposits, dividends, cashMovements, hasUnparsedRows, fxSamples: dryRun ? fxSamples : [] },
      { params: { dryRun } },
    ),

  // Definições do agregado (taxa de conversão da corretora).
  settings: () => api.get<InvestmentSettings>('/api/investments/settings'),

  saveSettings: (data: InvestmentSettings) =>
    api.put<InvestmentSettings>('/api/investments/settings', data),

  // Dividendos (lista + totais em EUR).
  earnings: () => api.get<EarningsEvent[]>('/api/investments/earnings'),

  dividends: () => api.get<InvestmentDividends>('/api/investments/dividends'),

  addDividend: (data: SaveDividendRequest) =>
    api.post<InvestmentDividends>('/api/investments/dividends', data),

  updateDividend: (id: string, data: SaveDividendRequest) =>
    api.put<InvestmentDividends>(`/api/investments/dividends/${id}`, data),

  deleteDividend: (id: string) =>
    api.delete<InvestmentDividends>(`/api/investments/dividends/${id}`),

  // Total líquido depositado na corretora (EUR) — métrica "Depósitos".
  deposits: () => api.get<InvestmentDeposits>('/api/investments/deposits'),

  // Adiciona um depósito à mão (debita opcionalmente uma conta). Devolve o total atualizado.
  addDeposit: (data: AddDepositRequest) =>
    api.post<InvestmentDeposits>('/api/investments/deposits', data),

  // Edita um depósito (reconcilia o saldo da conta). Devolve o total atualizado.
  updateDeposit: (id: string, data: AddDepositRequest) =>
    api.put<InvestmentDeposits>(`/api/investments/deposits/${id}`, data),

  // Elimina um depósito (devolve ao saldo o que debitou). Devolve o total atualizado.
  deleteDeposit: (id: string) =>
    api.delete<InvestmentDeposits>(`/api/investments/deposits/${id}`),

  // Cotação histórica de um ticker (preço real), para a pré-visualização no modal.
  quoteHistory: (symbol: string, range: HistoryRange = {}) =>
    api.get<InstrumentPriceHistory>('/api/investments/quote-history', {
      params: { symbol, from: range.from || undefined, to: range.to || undefined },
    }),
}
