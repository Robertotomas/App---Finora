import { describe, it, expect } from 'vitest'
import { analyzeStatement, detectBroker, tableFromRows } from './index'
import type { NormalizedImport } from './types'
import { InvestmentOperation } from '@/types/investment'
import { etoroSymbol } from './etoro'
import { saxoSymbol } from './saxo'
import { parseDate } from './shared'
import { parseXtbRows } from './xtb'
import { xtbNewToLegacyRows } from './read'

const { Buy, Sell } = InvestmentOperation

function parse(raw: string[][], broker: string): NormalizedImport {
  const ctx = { fileName: 'x.csv', sheetNames: ['S'], xtbRows: null, rawRows: raw, table: tableFromRows(raw) }
  expect(detectBroker(ctx).adapter?.id).toBe(broker)
  const o = analyzeStatement(ctx)
  if (o.kind !== 'ready') throw new Error(JSON.stringify(o))
  return o.data
}
const brief = (r: NormalizedImport) => r.trades.map((t) => [t.providerSymbol, t.operation, t.quantity, t.unitPrice, t.currency])
const cash = (r: NormalizedImport) => (r.cashMovements ?? []).map((m) => [m.kind, m.amount])
const unique = (r: NormalizedImport) => {
  const ids = [...r.trades, ...r.deposits, ...r.dividends, ...(r.cashMovements ?? [])].map((x) => x.externalId)
  expect(new Set(ids).size).toBe(ids.length)
}

describe('Scalable Capital', () => {
  const H = ['date', 'time', 'status', 'reference', 'description', 'assetType', 'type', 'isin', 'shares', 'price', 'amount', 'fee', 'tax', 'currency']
  const r = parse([H,
    ['2026-01-02', '09:00:00', 'Executed', 'REF-000001', 'Deposit', 'Cash', 'Deposit', '', '', '', '1.500,00', '0,00', '0,00', 'EUR'],
    ['2026-01-03', '10:00:00', 'Executed', 'REF-000002', 'ETF Mundo', 'Security', 'Buy', 'IE00B4L5Y983', '5', '100,50', '-502,50', '0,99', '0,00', 'EUR'],
    ['2026-01-04', '02:00:00', 'Executed', 'REF-000003', 'ETF Mundo', 'Security', 'Savings plan', 'IE00B4L5Y983', '0,5', '120,00', '-60,00', '0,00', '0,00', 'EUR'],
    ['2026-01-05', '11:00:00', 'Cancelled', 'REF-000004', 'Apple', 'Security', 'Buy', 'US0378331005', '1', '230,00', '-230,00', '0,99', '0,00', 'EUR'],
    ['2026-01-15', '08:00:00', 'Executed', 'REF-000005', 'ETF Mundo', 'Cash', 'Distribution', 'IE00B4L5Y983', '', '', '2,00', '0,00', '0,30', 'EUR'],
    ['2026-02-02', '09:00:00', 'Executed', 'REF-000006', 'Withdrawal', 'Cash', 'Withdrawal', '', '', '', '-100,00', '0,00', '', 'EUR'],
  ], 'scalable')
  it('ignora ordens canceladas e conta o plano de poupança como compra', () => {
    expect(brief(r)).toEqual([['IE00B4L5Y983', Buy, 5, 100.5, 'EUR'], ['IE00B4L5Y983', Buy, 0.5, 120, 'EUR']])
  })
  it('depósitos, dividendos e comissões', () => {
    expect(r.deposits.map((d) => d.amount)).toEqual([1500, -100])
    expect(r.dividends[0]).toMatchObject({ amountGross: 2, withholdingTax: 0.3 })
    expect(cash(r)).toEqual([['fee', -0.99]])
    unique(r)
  })
})

describe('Trade Republic — exportação oficial', () => {
  const H = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency', 'description', 'transaction_id']
  const row = (cat: string, type: string, cls: string, sym: string, sh: string, p: string, a: string, fee: string, tax: string, id: string) =>
    ['2026-01-10T14:30:00.000Z', '2026-01-10', 'DEFAULT', cat, type, cls, sym, sym, sh, p, a, fee, tax, 'EUR', type, `0000-0000-${id}`]
  const r = parse([H,
    row('CASH', 'CUSTOMER_INBOUND', '', '', '', '', '500.00', '', '', '1'),
    row('TRADING', 'BUY', 'FUND', 'IE00B4L5Y983', '2.00', '100.00', '-200.00', '-1.00', '', '2'),
    row('TRADING', 'SELL', 'STOCK', 'US0378331005', '-1.00', '200.00', '200.00', '-1.00', '-5.00', '3'),
    row('TRADING', 'BUY', 'CRYPTO', 'BTC', '0.001', '90000.00', '-90.00', '', '', '4'),
    row('CASH', 'DIVIDEND', 'STOCK', 'US0378331005', '', '', '2.00', '', '-0.30', '5'),
    row('CASH', 'INTEREST_PAYMENT', '', '', '', '', '1.50', '', '-0.40', '6'),
    row('CASH', 'CARD_TRANSACTION', '', '', '', '', '-12.34', '', '', '7'),
    row('CASH', 'TRANSFER_OUTBOUND', '', '', '', '', '-50.00', '', '', '8'),
  ], 'tradeRepublic')
  it('negócios (cripto com par em EUR, para não apanhar um título com o mesmo código)', () => {
    expect(brief(r)).toEqual([['IE00B4L5Y983', Buy, 2, 100, 'EUR'], ['US0378331005', Sell, 1, 200, 'EUR'], ['BTC-EUR', Buy, 0.001, 90000, 'EUR']])
  })
  it('depósitos, dividendos, juros e comissões', () => {
    expect(r.deposits.map((d) => d.amount)).toEqual([500, -50])
    expect(r.dividends).toHaveLength(1)
    expect(r.dividends[0]).toMatchObject({ amountGross: 2, withholdingTax: 0.3 })
    expect(cash(r)).toEqual([['fee', -1], ['fee', -6], ['interest', 1.1], ['other', -12.34]])
    unique(r)
  })
})

describe('eToro — Account Activity', () => {
  const H = ['Date', 'Type', 'Details', 'Amount', 'Units', 'Realized Equity Change', 'Realized Equity', 'Balance', 'Position ID', 'Asset type', 'NWA']
  const row = (d: string, t: string, det: string, a: string, u: string, pos: string, asset: string) => [d, t, det, a, u, '0.00', '0.00', '0.00', pos, asset, '0.00']
  const r = parse([H,
    row('02/01/2026 09:00:00', 'Deposit', 'USD', '1,000.00', '-', '-', ''),
    row('03/01/2026 15:00:00', 'Open Position', 'AAPL/USD', '200.00', '1.000000', '3000000001', 'Stocks'),
    row('04/01/2026 15:00:00', 'Open Position', 'NKE/USD', '100.00', '0.400000', '3000000002', 'CFD'),
    row('14/02/2026 00:10:00', 'Dividend', 'AAPL/USD', '0.17', '-', '3000000001', 'Stocks'),
    row('20/02/2026 20:00:00', 'Position closed', 'AAPL/USD', '105.00', '0.500000', '3000000001', 'Stocks'),
    row('21/02/2026 20:00:00', 'Position closed', 'AAPL/USD', '110.00', '0.500000', '3000000001', 'Stocks'),
    row('22/02/2026 20:00:00', 'Position closed', 'NKE/USD', '120.00', '0.400000', '3000000002', 'CFD'),
    row('10/03/2026 15:15:01', 'SDRT', 'VOD.L/GBX', '(0.50)', '-', '3000000003', 'Stocks'),
    row('15/03/2026 13:09:09', 'Withdraw Request', '-', '-100.00', '-', '-', ''),
  ], 'etoro')
  it('ações como posições (fechos parciais separados); CFD só no dinheiro', () => {
    expect(brief(r)).toEqual([['AAPL', Buy, 1, 200, 'USD'], ['AAPL', Sell, 0.5, 210, 'USD'], ['AAPL', Sell, 0.5, 220, 'USD']])
    expect(cash(r)).toEqual([['other', -100], ['other', 120], ['fee', -0.5]])
    expect(r.trades[0].date).toBe('2026-01-03')
    expect(r.warnings).toHaveLength(1)
  })
  it('depósitos, levantamentos e dividendos', () => {
    expect(r.deposits.map((d) => d.amount)).toEqual([1000, -100])
    expect(r.dividends).toHaveLength(1)
    unique(r)
  })
  it('símbolos no formato do Yahoo', () => {
    expect(['VWCE.DE/EUR', 'BRK.B/USD', 'ASML.NV/EUR', 'VOD.L/GBX', 'NESN.ZU/CHF', 'AAPL.US/USD'].map(etoroSymbol))
      .toEqual(['VWCE.DE', 'BRK-B', 'ASML.AS', 'VOD.L', 'NESN.SW', 'AAPL'])
  })
})

describe('Saxo — Transactions', () => {
  const H = ['Client ID', 'Trade Date', 'Value Date', 'Type', 'Instrument', 'Instrument ISIN', 'Instrument currency', 'Exchange Description', 'Instrument Symbol', 'Event', 'Amount', 'Order ID', 'Conversion Rate']
  const row = (d: string, t: string, ccy: string, sym: string, ev: string, a: string, rate: string) => ['', d, d, t, sym, '', ccy, '', sym, ev, a, '', rate]
  const r = parse([H,
    row('16-Dec-2025', 'Cash Transfer', 'EUR', '', 'Deposit', '500', '1'),
    row('17-Dec-2025', 'Trade', 'USD', 'NVDA:xnas', 'Buy 3 @ 134.85 USD', '-388,10', '0.9592'),
    row('17-Dec-2025', 'Trade', 'USD', 'NVDA:xnas', 'Buy 3 @ 134.85 USD', '-388,10', '0.9592'),
    row('16-mei-2026', 'Transactie', 'EUR', 'VUSA:xams', 'Verkoop 1,500 @ 110.01 EUR', '165015', '1'),
    row('02-Apr-2026', 'Corporate action', 'EUR', 'VUSA:xams', 'Dividend', '1.83', '1'),
    row('02-Apr-2026', 'Cash amount', 'USD', '', 'Custody Fee', '-0.42', '0.9577'),
  ], 'saxo')
  it('lê o negócio do texto do Event (milhares com vírgula, NL) e mantém compras iguais', () => {
    expect(brief(r)).toEqual([['NVDA', Buy, 3, 134.85, 'USD'], ['NVDA', Buy, 3, 134.85, 'USD'], ['VUSA.AS', Sell, 1500, 110.01, 'EUR']])
    expect(r.trades[2].date).toBe('2026-05-16')
    unique(r)
  })
  it('depósitos, dividendos e taxas na moeda da conta', () => {
    expect(r.deposits).toEqual([expect.objectContaining({ amount: 500, currency: 'EUR' })])
    expect(r.dividends).toHaveLength(1)
    expect(cash(r)).toEqual([['fee', -0.42]])
  })
  it('datas e símbolos', () => {
    expect(['01-okt-2025', '2025-03-04', '23/12/24 15:18', 'May 5, 2020, 10:10'].map((d) => parseDate(d))).toEqual(['2025-10-01', '2025-03-04', '2024-12-23', '2020-05-05'])
    expect(saxoSymbol('VWRA:xlon')).toBe('VWRA.L')
  })
})

describe('IBKR Flex', () => {
  it('Cash Transactions: depósitos, dividendos com retenção, juros e taxas; sem contar o resumo', () => {
    const H = ['CurrencyPrimary', 'AssetClass', 'Symbol', 'Description', 'SettleDate', 'Amount', 'Type', 'TransactionID', 'LevelOfDetail']
    const r = parse([H,
      ['EUR', '', '', 'CASH RECEIPTS', '20260110', '3000', 'Deposits/Withdrawals', '1', 'DETAIL'],
      ['EUR', '', '', 'CASH RECEIPTS', '20260110', '3000', 'Deposits/Withdrawals', '', 'SUMMARY'],
      ['USD', 'STK', '', 'AAPL(US0378331005) CASH DIVIDEND', '20260215', '1.5', 'Dividends', '2', 'DETAIL'],
      ['USD', 'STK', '', 'AAPL(US0378331005) CASH DIVIDEND - US TAX', '20260215', '-0.23', 'Withholding Tax', '3', 'DETAIL'],
      ['EUR', '', '', 'EUR CREDIT INT', '20260403', '0.42', 'Broker Interest Received', '4', 'DETAIL'],
      ['USD', '', '', 'MINIMUM FEE', '20260403', '-3', 'Other Fees', '5', 'DETAIL'],
    ], 'ibkr')
    expect(r.trades).toHaveLength(0)
    expect(r.deposits).toEqual([{ date: '2026-01-10', amount: 3000, currency: 'EUR', externalId: 'ibkr:dep:2026-01-10:3000' }])
    expect(r.dividends).toEqual([{ providerSymbol: 'AAPL', date: '2026-02-15', amountGross: 1.5, withholdingTax: 0.23, currency: 'USD', externalId: 'ibkr:div:2026-02-15:AAPL:1.5' }])
    expect(cash(r)).toEqual([['interest', 0.42], ['fee', -3]])
  })
  it('Trades: conversões de moeda e linhas de ordem não são negócios', () => {
    const H = ['ClientAccountID', 'CurrencyPrimary', 'AssetClass', 'Symbol', 'TradeDate', 'Quantity', 'TradePrice', 'Buy/Sell', 'TransactionID', 'LevelOfDetail']
    const r = parse([H,
      ['U1', 'USD', 'STK', 'AAPL', '20260115', '10', '200.5', 'BUY', '5000000001', 'EXECUTION'],
      ['U1', 'USD', 'STK', 'AAPL', '20260115', '10', '200.5', 'BUY', '', 'ORDER'],
      ['U1', 'USD', 'CASH', 'EUR.USD', '20260114', '1000', '1.03', 'BUY', '5000000002', 'EXECUTION'],
    ], 'ibkr')
    expect(brief(r)).toEqual([['AAPL', Buy, 10, 200.5, 'USD']])
  })
})

describe('Preços em pence (Londres)', () => {
  const H = ['Action', 'Time (UTC)', 'ISIN', 'Ticker', 'Name', 'ID', 'No. of shares', 'Price / share', 'Currency (Price / share)', 'Total', 'Currency (Total)']
  it('GBX segue como GBX (o servidor converte) e com o sufixo de Londres; GBp não é confundido com GBP', () => {
    const row = (ccy: string, id: string) => ['Market buy', '2026-05-05 10:00:00', 'IE00B3XXRP09', 'VUSA', 'Vanguard S&P 500', id, '2', '8500', ccy, '202', 'EUR']
    const r = parse([H, row('GBX', 'EOF900000001'), row('GBp', 'EOF900000002'), row('GBP', 'EOF900000003')], 'trading212')
    expect(brief(r)).toEqual([['VUSA.L', Buy, 2, 8500, 'GBX'], ['VUSA.L', Buy, 2, 8500, 'GBX'], ['VUSA', Buy, 2, 8500, 'GBP']])
  })
})

describe('Regressões encontradas com extratos de exemplo', () => {
  it('Trading 212: "Exchange rate" não é a bolsa', () => {
    const r = parse([['Action', 'Time', 'ISIN', 'Ticker', 'Name', 'ID', 'No. of shares', 'Price / share', 'Currency (Price / share)', 'Exchange rate', 'Total'],
      ['Market buy', '2026-05-05 10:00:00', 'IE00BK5BQT80', 'VWCE', 'Vanguard', 'EOF900000001', '1', '120', 'EUR', '1.00000', '120']], 'trading212')
    expect(r.trades[0]).toMatchObject({ exchange: '', isin: 'IE00BK5BQT80', providerSymbol: 'VWCE' })
  })
  it('Revolut: "USD 1,200" são mil e duzentos', () => {
    const r = parse([['Date', 'Ticker', 'Type', 'Quantity', 'Price per share', 'Total Amount', 'Currency', 'FX Rate'],
      ['2026-01-02T10:00:00Z', '', 'CASH TOP-UP', '', '', 'USD 1,200', 'USD', '1.04'],
      ['2026-01-03T10:00:00Z', 'BKNG', 'BUY - MARKET', '0.2', 'USD 5,000', 'USD 1,000', 'USD', '1.04'],
      ['2026-01-04T10:00:00Z', 'AAPL', 'BUY - MARKET', '0.5', 'USD 200.50', 'USD 100.25', 'USD', '1.04']], 'revolut')
    expect(r.deposits[0].amount).toBe(1200)
    expect(r.trades.map((t) => t.unitPrice)).toEqual([5000, 200.5])
  })
  it('DEGIRO: a contrapartida interna do levantamento não conta', () => {
    const row = (desc: string, a: string) => ['26-08-2025', '13:30', '26-08-2025', '', '', desc, '', 'EUR', a, 'EUR', '0,00', '']
    const r = parse([['Date', 'Time', 'Value date', 'Product', 'ISIN', 'Description', 'FX', 'Change', '', 'Balance', '', 'Order Id'],
      row('Processed Flatex Withdrawal', '15,10'), row('flatex Withdrawal', '-15,10'), row('Levantamento de divisa', '-457,52'), row('iDEAL Deposit', '27,80')], 'degiro')
    expect(r.deposits.map((d) => d.amount)).toEqual([-15.1, 27.8])
  })
  it('IBKR Flex: bolsas europeias e classes de ação no formato do Yahoo', () => {
    const H = ['ClientAccountID', 'CurrencyPrimary', 'AssetClass', 'Symbol', 'ListingExchange', 'TradeDate', 'Quantity', 'TradePrice', 'Buy/Sell', 'TransactionID']
    const row = (s: string, ex: string, id: string) => ['U1', 'USD', 'STK', s, ex, '20260115', '1', '100', 'BUY', id]
    const r = parse([H, row('VWCE', 'IBIS2', '5000000001'), row('VWRA', 'LSEETF', '5000000002'), row('BRK B', 'NYSE', '5000000003')], 'ibkr')
    expect(r.trades.map((t) => t.providerSymbol)).toEqual(['VWCE.DE', 'VWRA.L', 'BRK-B'])
  })
})

describe('XTB — nomes de tipos e CSV', () => {
  const H = ['ID', 'Type', 'Time', 'Symbol', 'Comment', 'Amount']
  const r = parseXtbRows(xtbNewToLegacyRows([H,
    ['1', 'Stocks/ETF purchase', '02.04.2025 14:21:03', 'SPYL.DE', 'OPEN BUY 35 @ 11.7400', '-410,90'],
    ['2', 'Ações/ETF compra', '03.04.2025 14:21:03', 'AAPL.US', 'OPEN BUY 1/1.5 @ 200.00', '-184,00'],
    ['3', 'Stocks/ETF sale', '10.04.2025 11:42:37', 'SPYL.DE', 'CLOSE BUY 5 @ 12.0000', '60'],
    ['4', 'Ações/ETF vende', '11.04.2025 11:42:37', 'SPYL.DE', 'CLOSE BUY 1 @ 12.0000', '12'],
    ['5', 'Free funds interests', '05.08.2025 03:16:39', '', 'Free-funds Interest', '1,20'],
  ])!)
  it('compras e vendas não caem nos movimentos de caixa', () => {
    expect(brief(r)).toEqual([['SPYL.DE', Buy, 35, 11.74, 'EUR'], ['AAPL', Buy, 1, 200, 'USD'], ['SPYL.DE', Sell, 5, 12, 'EUR'], ['SPYL.DE', Sell, 1, 12, 'EUR']])
    expect(r.trades[0].date).toBe('2025-04-02')
    expect(r.trades[1].fxRateToEur).toBe(0.92)
    expect(cash(r)).toEqual([['interest', 1.2]])
  })
})

describe('Freetrade não é confundida com a DEGIRO nem com a Revolut', () => {
  it('segue pelo genérico', () => {
    const raw = [['Title', 'Type', 'Timestamp', 'Account Currency', 'Total Amount', 'Buy / Sell', 'Ticker', 'ISIN', 'Quantity', 'Venue', 'Order ID', 'Instrument Currency', 'Price per Share', 'FX Rate'],
      ['Apple', 'ORDER', '2026-01-02T10:00:00Z', 'GBP', '100', 'BUY', 'AAPL', 'US0378331005', '1', 'NASDAQ', 'ORDEM00001', 'USD', '130', '1.3']]
    expect(detectBroker({ fileName: 'x.csv', sheetNames: ['S'], xtbRows: null, rawRows: raw, table: tableFromRows(raw) }).adapter).toBeNull()
  })
})

describe('Genérico — não importar dados errados em silêncio', () => {
  const run = (rows: string[][]) => {
    const raw = [['Date', 'Action', 'Symbol', 'Quantity', 'Price'], ...rows]
    const o = analyzeStatement({ fileName: 'x.csv', sheetNames: ['S'], xtbRows: null, rawRows: raw, table: tableFromRows(raw) })
    if (o.kind !== 'ready') throw new Error(JSON.stringify(o))
    return o.data
  }
  it('datas americanas e moeda junto do preço', () => {
    const r = run([['11/01/2023', 'Buy', 'SPY', '1', '$420.10'], ['10/31/2023', 'Buy', 'SPY', '1', '$419.00']])
    expect(r.trades.map((t) => [t.date, t.currency])).toEqual([['2023-11-01', 'USD'], ['2023-10-31', 'USD']])
  })
  it('ISIN junto do nome', () => {
    const raw = [['Security / ISIN', 'Transaction Type', 'Quantity', 'Share Price', 'Trade Date/Time'], ['Vanguard / ISIN IE00BK5BQT80', 'Buy', '2.5', '£110.79', '23/12/24 15:18:12']]
    const o = analyzeStatement({ fileName: 'x.csv', sheetNames: ['S'], xtbRows: null, rawRows: raw, table: tableFromRows(raw) })
    expect(o.kind === 'ready' && brief(o.data)).toEqual([['IE00BK5BQT80', Buy, 2.5, 110.79, 'GBP']])
  })
  it('data ilegível → linha não reconhecida', () => {
    const r = run([['ontem', 'Buy', 'SPY', '1', '10'], ['2026-01-02', 'Buy', 'SPY', '1', '10']])
    expect(r.trades).toHaveLength(1)
    expect(r.hasUnparsedRows).toBe(true)
  })
})
