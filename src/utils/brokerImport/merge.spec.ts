import { describe, it, expect } from 'vitest'
import { InstrumentType, InvestmentOperation } from '@/types/investment'
import { mergeImports } from './merge'
import type { NormalizedImport } from './types'

const trade = (date: string, id: string) => ({
  providerSymbol: 'AAPL', baseSymbol: 'AAPL', name: 'Apple', currency: 'USD', exchange: '', type: InstrumentType.Stock,
  operation: InvestmentOperation.Buy, date, quantity: 1, unitPrice: 1, fxRateToEur: null, externalId: id,
})
const sample = { currency: 'USD', date: '2026-01-01', operation: InvestmentOperation.Buy, quantity: 1, unitPrice: 1, amountEur: 1 }
const make = (o: Partial<NormalizedImport>): NormalizedImport => ({
  broker: 'trading212', brokerLabel: 'Trading 212', trades: [], deposits: [], dividends: [], fxSamples: [], warnings: [], hasUnparsedRows: false, ...o,
})
const deposit = { date: '2026-01-01', amount: 1, currency: 'EUR', externalId: 'd1' }
const fee = (percent: number) => ({ percent, source: 'explicit' as const, sampleSize: 5 })

describe('mergeImports', () => {
  it('um só ficheiro fica igual', () => {
    const d = make({ trades: [trade('2026-01-01', 'a')], warnings: ['x'], fxSamples: [sample] })
    expect(mergeImports([{ name: 'a.csv', data: d }])).toEqual({ ...d, cashMovements: [], fxFee: undefined })
  })
  it('mesma corretora: junta tudo e usa a taxa do ficheiro mais recente', () => {
    const r = mergeImports([
      { name: '2026.csv', data: make({ trades: [trade('2026-05-01', 'b')], fxFee: fee(0.15), warnings: ['aviso'] }) },
      { name: '2025.csv', data: make({ trades: [trade('2025-05-01', 'a')], fxFee: fee(0.5), hasUnparsedRows: true }) },
    ])
    expect(r.trades.map((t) => t.externalId)).toEqual(['b', 'a'])
    expect(r.fxFee?.percent).toBe(0.15)
    expect(r.warnings).toEqual(['2026.csv: aviso'])
    expect(r.hasUnparsedRows).toBe(true)
  })
  it('corretoras diferentes: não propõe taxa de conversão', () => {
    const r = mergeImports([
      { name: 'a', data: make({ fxFee: fee(0.15) }) },
      { name: 'b', data: make({ broker: 'xtb', brokerLabel: 'XTB', fxSamples: [sample] }) },
    ])
    expect(r.fxFee).toBeUndefined()
    expect(r.fxSamples).toEqual([])
  })
  it('DEGIRO: avisa se faltar um dos dois ficheiros', () => {
    const tx = { name: 'Transactions.csv', data: make({ broker: 'degiro', trades: [trade('2026-01-01', 'a')] }) }
    const acc = { name: 'Account.csv', data: make({ broker: 'degiro', deposits: [deposit] }) }
    expect(mergeImports([tx]).warnings[0]).toContain('Extrato de conta')
    expect(mergeImports([acc]).warnings[0]).toContain('ficheiro de Transações')
    expect(mergeImports([tx, acc]).warnings).toEqual([])
  })
})
