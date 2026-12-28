import type { BrokerCashMovement, BrokerDeposit, BrokerDividend } from '@/types/investment'
import { compositeKeyer, exactCol, headerScore, normalize, parseDate, parseNumber, round6 } from './shared'
import type { TableAdapter, TableExtras } from './tableAdapter'
import type { StatementContext, TableData } from './types'

/**
 * Trade Republic (exportação do pytr: "Date;Type;Value;Note;ISIN;Shares;Fees;Taxes", também em DE/NL).
 * Negócios pelo caminho genérico (chave composta `{perfil}:…`, como sempre; o preço deriva do valor).
 * Aqui: depósitos/levantamentos e dividendos (valor líquido + impostos). Conta em EUR → sem taxa de câmbio.
 */

const GROUPS = [
  ['date', 'datum'],
  ['type', 'typ', 'transactietype', 'transaction type'],
  ['value', 'wert', 'waarde (netto)', 'waarde'],
  ['note', 'notiz', 'opmerking'],
  ['isin'],
  ['shares', 'stuck', 'aantal'],
  ['fees', 'gebuhren', 'kosten'],
  ['taxes', 'steuern', 'belasting'],
]

const DEPOSIT_RE = /^(deposit|einzahlung|storting|deposito)/
const WITHDRAW_RE = /^(removal|withdrawal|auszahlung|onttrekking|levantamento)/
const DIVIDEND_RE = /^(dividend|dividende|distribution|ausschuttung|uitkering)/

export function tradeRepublicExtras(table: TableData): TableExtras {
  const h = table.headers
  const col = {
    date: exactCol(h, GROUPS[0]),
    type: exactCol(h, GROUPS[1]),
    value: exactCol(h, GROUPS[2]),
    isin: exactCol(h, GROUPS[4]),
    taxes: exactCol(h, GROUPS[7]),
  }
  const key = compositeKeyer()
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  for (const r of table.rows) {
    const type = normalize(r[col.type] ?? '')
    const value = parseNumber(r[col.value])
    if (!type || value == null || value === 0) continue
    const date = parseDate(r[col.date])

    if (DEPOSIT_RE.test(type) || WITHDRAW_RE.test(type)) {
      const signed = WITHDRAW_RE.test(type) ? -Math.abs(value) : Math.abs(value)
      deposits.push({ date, amount: round6(signed), currency: 'EUR', externalId: key(`tr:dep:${date}:${signed}`) })
    } else if (DIVIDEND_RE.test(type)) {
      const isin = String(r[col.isin] ?? '').trim().toUpperCase()
      if (!isin || value <= 0) continue
      const tax = Math.abs(parseNumber(r[col.taxes]) ?? 0)
      dividends.push({
        providerSymbol: isin,
        date,
        amountGross: round6(value + tax),
        withholdingTax: round6(tax),
        currency: 'EUR',
        externalId: key(`tr:div:${date}:${isin}:${value}`),
      })
    }
  }
  return { deposits, dividends }
}

export const tradeRepublicAdapter: TableAdapter = {
  id: 'tradeRepublic',
  label: 'Trade Republic',
  kind: 'table',
  detect(ctx: StatementContext) {
    const s = headerScore(ctx.table?.headers ?? [], GROUPS)
    return s >= 0.85 ? 0.85 : s >= 0.7 ? 0.5 : 0
  },
  extras: tradeRepublicExtras,
}

/* ── Exportação oficial da app (2025+): "datetime","date","account_type","category","type",…,"transaction_id" ── */

const EXPORT_GROUPS = [['account type'], ['category'], ['type'], ['asset class'], ['shares'], ['amount'], ['transaction id']]

/** Cripto vem só com o código ("BTC"), que no Yahoo é outro título → "BTC-EUR". */
function prepareExport(table: TableData): TableData {
  const asset = exactCol(table.headers, ['asset class'])
  const symbol = exactCol(table.headers, ['symbol'])
  const rows = table.rows.map((r) =>
    normalize(r[asset] ?? '') === 'crypto' && /^[A-Z0-9]{2,6}$/i.test((r[symbol] ?? '').trim())
      ? r.map((c, i) => (i === symbol ? `${c.trim().toUpperCase()}-EUR` : c))
      : r)
  return { headers: table.headers, rows }
}

export function tradeRepublicExportExtras(table: TableData): TableExtras {
  const c = (name: string) => exactCol(table.headers, [name])
  const col = { date: c('date'), category: c('category'), type: c('type'), name: c('name'), symbol: c('symbol'), amount: c('amount'), fee: c('fee'), tax: c('tax'), ccy: c('currency'), desc: c('description'), id: c('transaction id') }
  const cell = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  const cashMovements: BrokerCashMovement[] = []
  for (const r of table.rows) {
    const type = normalize(cell(r, col.type))
    const id = cell(r, col.id)
    if (!type || !id) continue
    const date = parseDate(cell(r, col.date))
    const currency = (cell(r, col.ccy) || 'EUR').toUpperCase()
    const amount = parseNumber(cell(r, col.amount)) ?? 0
    // Comissão e imposto vêm à parte do montante, já com sinal (negativo = pago).
    const charges = (parseNumber(cell(r, col.fee)) ?? 0) + (parseNumber(cell(r, col.tax)) ?? 0)
    const cash = (value: number, kind: BrokerCashMovement['kind'], description: string) => {
      if (value) cashMovements.push({ date, amount: round6(value), currency, kind, description, externalId: `tr:cash:${id}` })
    }

    if (normalize(cell(r, col.category)) === 'trading') {
      cash(charges, 'fee', `Comissão e impostos · ${cell(r, col.name)}`)
    } else if (/inbound|inpayment|outbound|outpayment/.test(type)) {
      if (amount) deposits.push({ date, amount: round6(amount), currency, externalId: `tr:dep:${id}` })
      cash(charges, 'fee', cell(r, col.desc))
    } else if (/^(dividend|distribution)$/.test(type) && amount > 0 && cell(r, col.symbol)) {
      dividends.push({
        providerSymbol: cell(r, col.symbol).toUpperCase(), date, amountGross: amount,
        withholdingTax: round6(Math.max(0, -charges)), currency, externalId: `tr:div:${id}`,
      })
    } else {
      cash(amount + charges, type.includes('interest') ? 'interest' : type.includes('fee') ? 'fee' : 'other', cell(r, col.desc) || cell(r, col.type))
    }
  }
  return { deposits, dividends, cashMovements }
}

export const tradeRepublicExportAdapter: TableAdapter = {
  id: 'tradeRepublic',
  label: 'Trade Republic',
  kind: 'table',
  detect: (ctx) => (headerScore(ctx.table?.headers ?? [], EXPORT_GROUPS) >= 0.85 ? 0.9 : 0),
  prepare: prepareExport,
  extras: tradeRepublicExportExtras,
}
