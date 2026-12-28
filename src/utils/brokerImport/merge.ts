import { tr } from '@/i18n'
import type { NormalizedImport } from './types'

export interface ParsedFile {
  name: string
  data: NormalizedImport
}

const DEGIRO_ONLY_TRADES = tr('Da DEGIRO só veio o ficheiro de Transações. Para os depósitos e dividendos, importe também o Extrato de conta.')
const DEGIRO_ONLY_ACCOUNT = tr('Da DEGIRO só veio o Extrato de conta. Para as compras e vendas, importe também o ficheiro de Transações.')

const lastTrade = (d: NormalizedImport) => d.trades.reduce((max, t) => (t.date > max ? t.date : max), '')

/**
 * Junta os extratos de vários ficheiros numa só importação. Vai tudo no mesmo pedido: o servidor ordena
 * por data (compras antes das vendas) e ignora o que se repetir entre ficheiros (externalId).
 */
export function mergeImports(files: ParsedFile[]): NormalizedImport {
  const all = files.map((f) => f.data)
  const oneBroker = new Set(all.map((d) => d.broker)).size === 1

  // A taxa de conversão é uma só para o agregado → com corretoras diferentes não se propõe nenhuma.
  // Da mesma corretora vale a do ficheiro com os negócios mais recentes.
  const withFee = all.filter((d) => d.fxFee).sort((a, b) => lastTrade(b).localeCompare(lastTrade(a)))
  const fxFee = oneBroker ? withFee[0]?.fxFee : undefined

  const warnings = files.flatMap((f) => f.data.warnings.map((w) => (files.length > 1 ? `${f.name}: ${w}` : w)))
  const degiro = all.filter((d) => d.broker === 'degiro')
  if (degiro.length > 0) {
    const hasTrades = degiro.some((d) => d.trades.length > 0)
    const hasAccount = degiro.some((d) => d.deposits.length + d.dividends.length > 0)
    if (hasTrades && !hasAccount) warnings.push(DEGIRO_ONLY_TRADES)
    if (hasAccount && !hasTrades) warnings.push(DEGIRO_ONLY_ACCOUNT)
  }

  return {
    broker: oneBroker ? all[0].broker : 'generic',
    brokerLabel: oneBroker ? all[0].brokerLabel : tr('Várias corretoras'),
    trades: all.flatMap((d) => d.trades),
    deposits: all.flatMap((d) => d.deposits),
    dividends: all.flatMap((d) => d.dividends),
    cashMovements: all.flatMap((d) => d.cashMovements ?? []),
    fxFee,
    fxSamples: oneBroker && !fxFee ? all.flatMap((d) => d.fxSamples) : [],
    warnings,
    hasUnparsedRows: all.some((d) => d.hasUnparsedRows),
  }
}
