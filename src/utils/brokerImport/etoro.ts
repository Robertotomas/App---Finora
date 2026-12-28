import { tr } from '@/i18n'
import { InstrumentType, InvestmentOperation } from '@/types/investment'
import type { BrokerCashMovement, BrokerDeposit, BrokerDividend, BrokerTrade } from '@/types/investment'
import { compositeKeyer, exactCol, headerScore, normalize, parseDate, parseNumber, round6 } from './shared'
import type { CustomAdapter } from './tableAdapter'
import type { NormalizedImport, StatementContext } from './types'

/**
 * eToro — extrato de conta, folha "Account Activity" (Date/Type/Details/Amount/Units/…/Position ID/Asset type).
 * Os montantes estão em USD (moeda da conta) seja qual for a bolsa → preço = montante / unidades, em USD.
 * CFD e cripto não são posições na FinoraFlow: contam só como dinheiro que sai (abrir) e entra (fechar).
 */

const ACCOUNT_CCY = 'USD'
const GROUPS = [['type'], ['details'], ['amount'], ['units'], ['position id'], ['realized equity change']]

/** Sufixos de bolsa da eToro que diferem dos do Yahoo. */
const SUFFIX: Record<string, string> = { NV: 'AS', ZU: 'SW', LSB: 'LS' }

export function etoroSymbol(details: string): string {
  const sym = details.split('/')[0].trim().toUpperCase()
  const m = sym.match(/^(.+)\.([A-Z]+)$/)
  if (!m) return sym
  if (m[2] === 'US') return m[1]
  if (/^[A-K]$/.test(m[2])) return `${m[1]}-${m[2]}` // classe de ação: BRK.B → BRK-B
  return `${m[1]}.${SUFFIX[m[2]] ?? m[2]}`
}

export function parseEtoro(ctx: StatementContext): NormalizedImport {
  const table = ctx.table!
  const h = table.headers
  const col = {
    date: exactCol(h, ['date']),
    type: exactCol(h, ['type']),
    details: exactCol(h, ['details']),
    amount: exactCol(h, ['amount']),
    units: exactCol(h, ['units', 'units / contracts']),
    position: exactCol(h, ['position id']),
    asset: exactCol(h, ['asset type']),
  }
  const cell = (r: string[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')
  const key = compositeKeyer()
  const trades: BrokerTrade[] = []
  const deposits: BrokerDeposit[] = []
  const dividends: BrokerDividend[] = []
  const cashMovements: BrokerCashMovement[] = []
  let otherAssets = 0
  let failed = 0

  for (const r of table.rows) {
    const type = normalize(cell(r, col.type))
    const amount = parseNumber(cell(r, col.amount))
    if (!type || amount == null || amount === 0) continue
    const rawDate = cell(r, col.date)
    const date = parseDate(rawDate)
    const details = cell(r, col.details)
    const pos = cell(r, col.position)
    const cash = (value: number, kind: BrokerCashMovement['kind']) =>
      cashMovements.push({
        date, amount: round6(value), currency: ACCOUNT_CCY, kind,
        description: `${cell(r, col.type)}${details && details !== '-' ? ` · ${details}` : ''}`,
        externalId: key(`etoro:cash:${rawDate}:${type}:${pos}:${amount}`),
      })

    const opens = type === 'open position'
    if (opens || type === 'position closed') {
      const asset = normalize(cell(r, col.asset))
      if (asset && !/^(stocks?|etfs?)$/.test(asset)) {
        otherAssets++
        cash(opens ? -Math.abs(amount) : amount, 'other')
        continue
      }
      const quantity = Math.abs(parseNumber(cell(r, col.units)) ?? 0)
      const symbol = etoroSymbol(details)
      if (!symbol || quantity === 0) { failed++; continue }
      trades.push({
        providerSymbol: symbol,
        baseSymbol: symbol.split('.')[0],
        isin: null,
        name: symbol,
        currency: ACCOUNT_CCY,
        exchange: '',
        type: asset.startsWith('etf') ? InstrumentType.Etf : InstrumentType.Stock,
        operation: opens ? InvestmentOperation.Buy : InvestmentOperation.Sell,
        date,
        quantity,
        unitPrice: round6(Math.abs(amount) / quantity),
        fxRateToEur: null,
        // A mesma posição pode ser fechada por partes → a data/hora faz parte da chave.
        externalId: key(`etoro:${opens ? 'open' : 'close'}:${pos}:${rawDate}`),
      })
    } else if (type === 'deposit') {
      deposits.push({ date, amount: Math.abs(amount), currency: ACCOUNT_CCY, externalId: key(`etoro:dep:${rawDate}:${amount}`) })
    } else if (type === 'withdraw request') {
      deposits.push({ date, amount: -Math.abs(amount), currency: ACCOUNT_CCY, externalId: key(`etoro:dep:${rawDate}:${amount}`) })
    } else if (type === 'dividend' && amount > 0) {
      dividends.push({
        providerSymbol: etoroSymbol(details), date, amountGross: amount, withholdingTax: 0, currency: ACCOUNT_CCY,
        externalId: key(`etoro:div:${rawDate}:${pos}:${amount}`),
      })
    } else {
      cash(amount, type.includes('interest') ? 'interest' : /fee|sdrt|tax/.test(type) ? 'fee' : 'other')
    }
  }

  const warnings: string[] = []
  if (otherAssets > 0) warnings.push(tr('{0} {1} só para os fundos livres, não como posições.', [otherAssets, otherAssets === 1 ? tr('movimento de CFD ou cripto conta') : tr('movimentos de CFD ou cripto contam')]))
  if (failed > 0) warnings.push(`${failed} ${failed === 1 ? tr('negócio não foi reconhecido') : tr('negócios não foram reconhecidos')}.`)
  return { broker: 'etoro', brokerLabel: 'eToro', trades, deposits, dividends, cashMovements, fxSamples: [], warnings, hasUnparsedRows: failed > 0 }
}

export const etoroAdapter: CustomAdapter = {
  id: 'etoro',
  label: 'eToro',
  kind: 'custom',
  detect: (ctx) => (headerScore(ctx.table?.headers ?? [], GROUPS) >= 0.8 ? 0.9 : 0),
  parse: parseEtoro,
}
