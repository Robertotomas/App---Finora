import { tr } from '@/i18n'
import { InvestmentOperation } from '@/types/investment'
import type { BrokerCashMovement, BrokerDeposit, BrokerDividend, BrokerTrade } from '@/types/investment'
import { BUY_RE, SELL_RE } from './generic'
import { compositeKeyer, exactCol, guessType, headerScore, normalize, parseDate, parseNumber, round6 } from './shared'
import type { CustomAdapter } from './tableAdapter'
import type { NormalizedImport, StatementContext } from './types'

/**
 * Saxo — "Transactions" (Trade Date/Type/Instrument Symbol/Event/Amount/Conversion Rate).
 * O negócio vem escrito no Event ("Buy 3 @ 134.85 USD"), sempre com ponto decimal; o Amount está na
 * moeda da conta. O ficheiro não indica essa moeda: deduz-se das linhas com câmbio 1.
 */

const GROUPS = [['trade date'], ['event'], ['instrument symbol'], ['conversion rate'], ['instrument currency'], ['amount']]

const MIC_SUFFIX: Record<string, string> = {
  xnas: '', xnys: '', arcx: '', xase: '', bats: '', xlon: '.L', xams: '.AS', xpar: '.PA', xetr: '.DE', xfra: '.F', xmil: '.MI',
  xmad: '.MC', xmce: '.MC', xswx: '.SW', xvtx: '.SW', xlis: '.LS', xbru: '.BR', xcse: '.CO', xsto: '.ST', xome: '.ST', xosl: '.OL',
  xhel: '.HE', xtse: '.TO', xhkg: '.HK',
}

export function saxoSymbol(v: string): string {
  const [sym, mic = ''] = v.trim().split(':')
  const base = sym.toUpperCase().replace(/[ /.]+/g, '-')
  return base + (MIC_SUFFIX[mic.toLowerCase()] ?? '')
}

export function parseSaxo(ctx: StatementContext): NormalizedImport {
  const table = ctx.table!
  const h = table.headers
  const c = (name: string) => exactCol(h, [name])
  const col = {
    date: c('trade date'), type: c('type'), name: c('instrument'), isin: c('instrument isin'), ccy: c('instrument currency'),
    exchange: c('exchange description'), symbol: c('instrument symbol'), event: c('event'), amount: c('amount'), rate: c('conversion rate'),
  }
  const cell = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')

  const count = new Map<string, number>()
  for (const r of table.rows) {
    const ccy = cell(r, col.ccy).toUpperCase()
    if (/^[A-Z]{3}$/.test(ccy) && parseNumber(cell(r, col.rate)) === 1) count.set(ccy, (count.get(ccy) ?? 0) + 1)
  }
  const accountCcy = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EUR'

  const key = compositeKeyer()
  const trades: BrokerTrade[] = []
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  const cashMovements: BrokerCashMovement[] = []
  let failed = 0

  for (const r of table.rows) {
    const event = cell(r, col.event)
    if (!event) continue
    const ev = normalize(event)
    const date = parseDate(cell(r, col.date))
    const symbol = saxoSymbol(cell(r, col.symbol))
    const amount = parseNumber(cell(r, col.amount))

    const m = event.match(/^(\S+)\s+-?([\d.,]+)\s*@\s*([\d.,]+)\s*([A-Za-z]{3})?/)
    if (m) {
      const num = (s: string) => Number(s.replace(/,/g, ''))
      const quantity = num(m[2])
      const price = num(m[3])
      const sell = SELL_RE.test(m[1])
      if (!symbol || !(quantity > 0) || !(price >= 0) || (!sell && !BUY_RE.test(m[1]))) { failed++; continue }
      const raw = m[4] || cell(r, col.ccy) || 'EUR'
      const currency = raw === 'GBp' ? 'GBX' : raw.toUpperCase()
      const name = cell(r, col.name) || symbol
      trades.push({
        providerSymbol: symbol,
        baseSymbol: symbol.split('.')[0],
        isin: cell(r, col.isin) || null,
        name,
        currency,
        exchange: cell(r, col.exchange),
        type: guessType(name, symbol),
        operation: sell ? InvestmentOperation.Sell : InvestmentOperation.Buy,
        date,
        quantity,
        unitPrice: price,
        fxRateToEur: currency === 'EUR' ? 1 : null,
        externalId: key(`saxo:${date}:${symbol}:${sell ? 'S' : 'B'}:${quantity}:${price}`),
      })
      continue
    }

    if (amount == null || amount === 0) continue
    if (/^(deposit|storting|einzahlung|deposito|versement|indbetaling)/.test(ev) || /^(withdraw|opname|auszahlung|levantamento|retrait|udbetaling)/.test(ev)) {
      deposits.push({ date, amount, currency: accountCcy, externalId: key(`saxo:dep:${date}:${amount}`) })
    } else if (/divid/.test(ev) && !/tax|belasting|steuer|imposto/.test(ev) && amount > 0 && symbol) {
      dividends.push({ providerSymbol: symbol, date, amountGross: amount, withholdingTax: 0, currency: accountCcy, externalId: key(`saxo:div:${date}:${symbol}:${amount}`) })
    } else {
      cashMovements.push({
        date, amount: round6(amount), currency: accountCcy, description: event,
        kind: /interest|rente|zins|juro/.test(ev) ? 'interest' : /fee|kosten|gebuhr|tax|belasting|comiss/.test(ev) ? 'fee' : 'other',
        externalId: key(`saxo:cash:${date}:${ev}:${amount}`),
      })
    }
  }

  const warnings = failed > 0 ? [`${failed} ${failed === 1 ? tr('negócio não foi reconhecido') : tr('negócios não foram reconhecidos')}.`] : []
  return { broker: 'saxo', brokerLabel: 'Saxo', trades, deposits, dividends, cashMovements, fxSamples: [], warnings, hasUnparsedRows: failed > 0 }
}

export const saxoAdapter: CustomAdapter = {
  id: 'saxo',
  label: 'Saxo',
  kind: 'custom',
  detect: (ctx) => (headerScore(ctx.table?.headers ?? [], GROUPS) >= 0.8 ? 0.9 : 0),
  parse: parseSaxo,
}
