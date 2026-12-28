import { tr } from '@/i18n'
import { InvestmentOperation } from '@/types/investment'
import type { BrokerCashMovement, BrokerDeposit, BrokerDividend, BrokerTrade } from '@/types/investment'
import { applyExchangeSuffix, attachWithholding, compositeKeyer, exactCol, guessType, headerScore, normalize, parseDate, round6 } from './shared'
import type { TaxLine } from './shared'
import type { CustomAdapter, TableAdapter, TableExtras } from './tableAdapter'
import type { NormalizedImport, StatementContext, TableData } from './types'

/**
 * Interactive Brokers. Dois formatos:
 * - **Flex Query** (CSV plano: ClientAccountID/AssetClass/Symbol/TradeDate/Quantity/TradePrice/IBCommission/
 *   FXRateToBase…): negócios pelo caminho genérico (externalId `{perfil}:{TransactionID}`).
 *   A secção **Cash Transactions** é outro CSV (Type/Amount/SettleDate…): depósitos, dividendos, juros e taxas.
 * - **Activity Statement** (CSV multi-secção "Trades,Header,…" / "Trades,Data,…"): parser próprio —
 *   negócios (só ações/ETFs), depósitos/levantamentos, dividendos e retenções na fonte.
 * A IBKR cobra a conversão de moeda em negócios Forex à parte → sem deteção de taxa.
 */

/** CSV Flex da secção "Cash Transactions" (sem quantidades nem preços). */
export function isFlexCash(table: TableData): boolean {
  const h = table.headers
  return headerScore(h, [['type'], ['amount'], ['currencyprimary'], ['description']]) === 1
    && headerScore(h, [['settledate', 'datetime', 'reportdate']]) === 1
    && exactCol(h, ['tradeprice', 'quantity']) < 0
}

/** Classes de ação: "BRK B" → "BRK-B" (formato do Yahoo). */
const dashed = (s: string) => s.trim().replace(/\s+/g, '-')

/** Só ações/ETFs e um nível de detalhe: conversões de moeda e linhas-resumo não são negócios. */
function prepareFlex(table: TableData): TableData {
  const asset = exactCol(table.headers, ['assetclass'])
  const level = exactCol(table.headers, ['levelofdetail'])
  const symbol = exactCol(table.headers, ['symbol'])
  const at = (r: string[], i: number) => (i >= 0 ? normalize(r[i] ?? '') : '')
  const hasExecutions = table.rows.some((r) => at(r, level) === 'execution')
  const rows = table.rows.filter((r) =>
    ['', 'stk', 'fund'].includes(at(r, asset)) && (!hasExecutions || at(r, level) === 'execution'))
    .map((r) => r.map((c, i) => (i === symbol ? dashed(c) : c)))
  return { headers: table.headers, rows }
}

export function ibkrFlexCashExtras(table: TableData): TableExtras {
  const c = (...names: string[]) => exactCol(table.headers, names)
  const col = { type: c('type'), amount: c('amount'), ccy: c('currencyprimary'), desc: c('description'), symbol: c('symbol'), date: c('settledate', 'datetime', 'reportdate'), id: c('transactionid'), level: c('levelofdetail') }
  const cell = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')
  const hasDetail = table.rows.some((r) => normalize(cell(r, col.level)) === 'detail')
  const key = compositeKeyer()
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  const taxes: TaxLine[] = []
  const cashMovements: BrokerCashMovement[] = []
  for (const r of table.rows) {
    if (hasDetail && normalize(cell(r, col.level)) !== 'detail') continue // resumo = as mesmas linhas somadas
    const type = normalize(cell(r, col.type))
    const amount = usNumber(cell(r, col.amount))
    if (!type || amount == null || amount === 0) continue
    const date = parseDate(cell(r, col.date))
    const currency = (cell(r, col.ccy) || 'EUR').toUpperCase().slice(0, 3)
    const desc = cell(r, col.desc)
    const symbol = dashed(cell(r, col.symbol) || (desc.match(/^\s*([^(]+?)\s*\(/)?.[1] ?? ''))
    const isDividend = /dividend/.test(type)
    // Chaves iguais às do Activity Statement: importar os dois ficheiros não duplica.
    if (type.startsWith('deposits')) {
      deposits.push({ date, amount, currency, externalId: key(`ibkr:dep:${date}:${amount}`) })
    } else if (isDividend && symbol && amount > 0) {
      const same = dividends.find((x) => x.providerSymbol === symbol && x.date === date)
      if (same) same.amountGross = round6(same.amountGross + amount)
      else dividends.push({ providerSymbol: symbol, date, amountGross: amount, withholdingTax: 0, currency, externalId: key(`ibkr:div:${date}:${symbol}:${amount}`) })
    } else if (type === 'withholding tax' && symbol && amount < 0) {
      taxes.push({ symbol, date, amount: -amount })
    } else {
      cashMovements.push({
        date, amount, currency, description: desc || cell(r, col.type),
        kind: /interest/.test(type) ? 'interest' : /fee|commission|tax/.test(type) ? 'fee' : 'other',
        externalId: `ibkr:cash:${cell(r, col.id) || key(`${date}:${type}:${amount}`)}`,
      })
    }
  }
  return { deposits, dividends: attachWithholding(dividends, taxes), cashMovements }
}

export const ibkrFlexAdapter: TableAdapter = {
  id: 'ibkr',
  label: 'Interactive Brokers',
  kind: 'table',
  detect(ctx: StatementContext) {
    const h = ctx.table?.headers ?? []
    if (ctx.table && isFlexCash(ctx.table)) return 0.9
    const specific = headerScore(h, [['clientaccountid'], ['tradeprice'], ['ibcommission'], ['fxratetobase'], ['assetclass'], ['ibexecid'], ['currencyprimary']])
    if (specific * 7 >= 2) return 0.9
    return specific > 0 ? 0.4 : 0
  },
  noTrades: isFlexCash,
  extendedExchanges: true,
  prepare: prepareFlex,
  extras: (table) => (isFlexCash(table) ? ibkrFlexCashExtras(table) : {}),
}

/** Números da IBKR: formato US com separador de milhares ("1,000.50"). */
function usNumber(v: unknown): number | null {
  const s = String(v ?? '').replace(/,/g, '').trim()
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

type Row = Record<string, string>

/** Agrupa as linhas "Secção,Header|Data,…" em objetos por secção (cada Data usa o último Header). */
export function ibkrSections(raw: string[][]): Map<string, Row[]> {
  const out = new Map<string, Row[]>()
  const headers = new Map<string, string[]>()
  for (const r of raw) {
    const section = String(r[0] ?? '').trim()
    const kind = String(r[1] ?? '').trim()
    if (!section) continue
    if (kind === 'Header') {
      headers.set(section, r.slice(2).map((c) => String(c ?? '').trim()))
    } else if (kind === 'Data') {
      const h = headers.get(section)
      if (!h) continue
      const obj: Row = {}
      h.forEach((name, i) => { if (name) obj[name] = String(r[i + 2] ?? '').trim() })
      const list = out.get(section) ?? []
      list.push(obj)
      out.set(section, list)
    }
  }
  return out
}

export function isIbkrActivity(raw: string[][]): boolean {
  return raw.some((r) => String(r[1] ?? '').trim() === 'Header' && /^(Trades|Statement|Account Information)$/.test(String(r[0] ?? '').trim()))
}

const isTotal = (v: string) => /^total/i.test(v)

function yahooSymbol(symbol: string, exchange: string): string {
  return applyExchangeSuffix(symbol.trim().toUpperCase().replace(/\s+/g, '-'), exchange, true)
}

export function parseIbkrActivity(raw: string[][]): NormalizedImport {
  const sections = ibkrSections(raw)
  const instruments = new Map<string, { exchange: string; isin: string; name: string }>()
  for (const i of sections.get('Financial Instrument Information') ?? []) {
    const sym = (i['Symbol'] ?? '').trim()
    if (!sym) continue
    instruments.set(sym, { exchange: i['Listing Exch'] ?? '', isin: i['Security ID'] ?? '', name: i['Description'] ?? '' })
  }
  const symbolFor = (sym: string) => yahooSymbol(sym, instruments.get(sym)?.exchange ?? '')

  const key = compositeKeyer()
  const trades: BrokerTrade[] = []
  let failed = 0
  for (const t of sections.get('Trades') ?? []) {
    if (t['DataDiscriminator'] && t['DataDiscriminator'] !== 'Order') continue
    if (!/^stocks?$/i.test(t['Asset Category'] ?? '')) continue
    const sym = (t['Symbol'] ?? '').trim()
    const qty = usNumber(t['Quantity'])
    const price = usNumber(t['T. Price'] ?? t['TradePrice'])
    const dateTime = t['Date/Time'] ?? ''
    if (!sym || qty == null || qty === 0 || price == null || price < 0) { failed++; continue }
    const currency = (t['Currency'] || 'USD').toUpperCase().slice(0, 3)
    const info = instruments.get(sym)
    const quantity = Math.abs(qty)
    trades.push({
      providerSymbol: symbolFor(sym),
      baseSymbol: sym,
      isin: info?.isin || null,
      name: info?.name || sym,
      currency,
      exchange: info?.exchange ?? '',
      type: guessType(info?.name ?? '', sym),
      operation: qty < 0 ? InvestmentOperation.Sell : InvestmentOperation.Buy,
      date: parseDate(dateTime),
      quantity,
      unitPrice: price,
      fxRateToEur: currency === 'EUR' ? 1 : null,
      externalId: key(`ibkr:${dateTime}:${sym}:${qty}:${price}`),
    })
  }

  const deposits: BrokerDeposit[] = []
  for (const d of sections.get('Deposits & Withdrawals') ?? []) {
    const ccy = d['Currency'] ?? ''
    if (!ccy || isTotal(ccy)) continue
    const amount = usNumber(d['Amount'])
    if (amount == null || amount === 0) continue
    const date = parseDate(d['Settle Date'] ?? d['Date'])
    deposits.push({ date, amount, currency: ccy.toUpperCase().slice(0, 3), externalId: key(`ibkr:dep:${date}:${amount}`) })
  }

  // "AAPL(US0378331005) Cash Dividend USD 0.24 per Share (Ordinary Dividend)" → AAPL
  const descSymbol = (desc: string) => (desc.match(/^\s*([^(]+?)\s*\(/)?.[1] ?? '').trim()
  const dividends: BrokerDividend[] = []
  for (const d of sections.get('Dividends') ?? []) {
    const ccy = d['Currency'] ?? ''
    if (!ccy || isTotal(ccy)) continue
    const amount = usNumber(d['Amount'])
    const sym = descSymbol(d['Description'] ?? '')
    if (!sym || amount == null || amount <= 0) continue
    const date = parseDate(d['Date'])
    const providerSymbol = symbolFor(sym)
    const same = dividends.find((x) => x.providerSymbol === providerSymbol && x.date === date)
    if (same) { same.amountGross = round6(same.amountGross + amount); continue }
    dividends.push({
      providerSymbol,
      date,
      amountGross: round6(amount),
      withholdingTax: 0,
      currency: ccy.toUpperCase().slice(0, 3),
      externalId: key(`ibkr:div:${date}:${sym}:${amount}`),
    })
  }
  const taxes: TaxLine[] = []
  for (const w of sections.get('Withholding Tax') ?? []) {
    const ccy = w['Currency'] ?? ''
    if (!ccy || isTotal(ccy)) continue
    const amount = usNumber(w['Amount'])
    const sym = descSymbol(w['Description'] ?? '')
    if (!sym || amount == null || amount >= 0) continue // positivos = estornos → ignorados
    taxes.push({ symbol: symbolFor(sym), date: parseDate(w['Date']), amount: Math.abs(amount) })
  }
  attachWithholding(dividends, taxes)

  const warnings: string[] = []
  if (failed > 0) warnings.push(`${failed} ${failed === 1 ? tr('negócio não foi reconhecido') : tr('negócios não foram reconhecidos')}.`)
  return {
    broker: 'ibkr',
    brokerLabel: 'Interactive Brokers',
    trades,
    deposits,
    dividends,
    fxSamples: [],
    warnings,
    hasUnparsedRows: failed > 0,
  }
}

export const ibkrActivityAdapter: CustomAdapter = {
  id: 'ibkr',
  label: 'Interactive Brokers',
  kind: 'custom',
  detect: (ctx: StatementContext) => (isIbkrActivity(ctx.rawRows) ? 0.95 : 0),
  parse: (ctx: StatementContext) => parseIbkrActivity(ctx.rawRows),
}
