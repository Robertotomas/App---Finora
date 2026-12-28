import type { BrokerCashMovement, BrokerDeposit, BrokerDividend } from '@/types/investment'
import { exactCol, headerScore, normalize, parseDate, parseNumber, round6 } from './shared'
import type { TableAdapter, TableExtras } from './tableAdapter'
import type { TableData } from './types'

/**
 * Scalable Capital (CSV "date;time;status;reference;description;assetType;type;isin;shares;price;amount;fee;tax;currency").
 * Negócios pelo caminho genérico, mas só das ordens executadas; o plano de poupança é uma compra.
 */

const GROUPS = [['status'], ['reference'], ['assettype'], ['type'], ['isin'], ['shares'], ['amount'], ['currency']]

function executedRows(table: TableData): string[][] {
  const status = exactCol(table.headers, ['status'])
  return table.rows.filter((r) => status < 0 || /^(executed|ausgefuhrt|settled)$/.test(normalize(r[status] ?? '')))
}

function prepare(table: TableData): TableData {
  const type = exactCol(table.headers, ['type'])
  const rows = executedRows(table).map((r) =>
    /^(savings plan|sparplan)$/.test(normalize(r[type] ?? '')) ? r.map((c, i) => (i === type ? 'Buy' : c)) : r)
  return { headers: table.headers, rows }
}

export function scalableExtras(table: TableData): TableExtras {
  const c = (name: string) => exactCol(table.headers, [name])
  const col = { date: c('date'), ref: c('reference'), desc: c('description'), asset: c('assettype'), type: c('type'), isin: c('isin'), amount: c('amount'), fee: c('fee'), tax: c('tax'), ccy: c('currency') }
  const cell = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  const cashMovements: BrokerCashMovement[] = []

  for (const r of executedRows(table)) {
    const type = normalize(cell(r, col.type))
    const ref = cell(r, col.ref)
    const date = parseDate(cell(r, col.date))
    const currency = (cell(r, col.ccy) || 'EUR').toUpperCase()
    const amount = parseNumber(cell(r, col.amount)) ?? 0
    const fee = parseNumber(cell(r, col.fee)) ?? 0
    const tax = parseNumber(cell(r, col.tax)) ?? 0
    const cash = (value: number, kind: BrokerCashMovement['kind'], description: string, prefix = 'cash') => {
      if (value) cashMovements.push({ date, amount: round6(value), currency, kind, description, externalId: `scalable:${prefix}:${ref}` })
    }

    if (normalize(cell(r, col.asset)) !== 'cash') {
      cash(-(fee + tax), 'fee', `Comissão e impostos · ${cell(r, col.desc)}`, 'fee')
    } else if (type === 'deposit' || type === 'withdrawal') {
      if (amount) deposits.push({ date, amount: type === 'deposit' ? Math.abs(amount) : -Math.abs(amount), currency, externalId: `scalable:dep:${ref}` })
    } else if ((type === 'distribution' || type === 'dividend') && amount > 0) {
      dividends.push({ providerSymbol: cell(r, col.isin).toUpperCase(), date, amountGross: amount, withholdingTax: Math.max(0, tax), currency, externalId: `scalable:div:${ref}` })
    } else {
      cash(amount - fee - tax, type.includes('interest') ? 'interest' : /tax|fee/.test(type) ? 'fee' : 'other', cell(r, col.desc) || cell(r, col.type))
    }
  }
  return { deposits, dividends, cashMovements }
}

export const scalableAdapter: TableAdapter = {
  id: 'scalable',
  label: 'Scalable Capital',
  kind: 'table',
  detect: (ctx) => (headerScore(ctx.table?.headers ?? [], GROUPS) >= 0.9 ? 0.9 : 0),
  prepare,
  extras: scalableExtras,
}
