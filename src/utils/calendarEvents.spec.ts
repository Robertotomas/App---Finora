import { describe, expect, it } from 'vitest'
import type { RecurringTransaction } from '@/types/recurringTransaction'
import { ReminderRepeat } from '@/types/reminder'
import type { Transaction } from '@/types/transaction'
import { buildEvents, monthGrid, projectBalances, type CalendarSources } from './calendarEvents'

const INCOME = 0, EXPENSE = 1, TRANSFER = 2

const tx = (over: Partial<Transaction>): Transaction =>
  ({ id: 't', accountId: 'a', householdId: 'h', type: EXPENSE, category: 10, amount: 10, date: '2027-01-10T00:00:00Z', splits: [], ...over }) as Transaction
const rec = (over: Partial<RecurringTransaction>): RecurringTransaction =>
  ({ id: 'r', accountId: 'a', householdId: 'h', type: EXPENSE, category: 20, amount: 100, frequency: 0, dayOfMonth: 5, startYear: 2026, startMonth: 1, ...over }) as RecurringTransaction
const sources = (over: Partial<CalendarSources>): CalendarSources =>
  ({ transactions: [], recurring: [], objectives: [], deposits: [], dividends: [], earnings: [], taxDates: [], reminders: [], ...over })

const accounts = [{ id: 'a', balance: 1000 }]

describe('monthGrid', () => {
  it('semanas completas, de segunda a domingo', () => {
    const dec = monthGrid(2026, 12) // começa a uma terça
    expect([dec[0], dec[dec.length - 1], dec.length]).toEqual(['2026-11-30', '2027-01-03', 35])
    expect(monthGrid(2027, 2)).toHaveLength(28) // segunda a domingo certos
    expect(monthGrid(2027, 5)).toHaveLength(42) // começa a um sábado
  })
})

describe('buildEvents', () => {
  const days = (y: number, m: number) => monthGrid(y, m)

  it('separa receitas de pagamentos e ignora transferências', () => {
    const map = buildEvents(sources({
      transactions: [tx({ id: '1', type: INCOME }), tx({ id: '2' }), tx({ id: '3', type: TRANSFER })],
    }), days(2027, 1))
    expect(map.get('2027-01-10')?.map((e) => e.kind)).toEqual(['income', 'payment'])
  })

  it('recorrente a 31 cai no último dia e respeita o fim exclusivo', () => {
    const recurring = [rec({ dayOfMonth: 31, endYear: 2027, endMonth: 5 })]
    expect(buildEvents(sources({ recurring }), days(2027, 4)).get('2027-04-30')).toHaveLength(1)
    const later = [...buildEvents(sources({ recurring }), days(2027, 6)).values()].flat()
    expect(later.filter((e) => e.kind === 'payment')).toEqual([])
  })

  it('diluída mostra a parte do mês; com mês de referência, o valor inteiro nesse mês', () => {
    const at = (r: RecurringTransaction, m: number) => buildEvents(sources({ recurring: [r] }), days(2027, m)).get(`2027-0${m}-05`)?.[0]?.amount
    const spread = rec({ frequency: 1, amount: 120 })
    const real = rec({ frequency: 1, amount: 120, annualMonth: 3 })
    expect([at(spread, 1), at(spread, 3)]).toEqual([10, 10])
    expect([at(real, 1), at(real, 3)]).toEqual([undefined, 120])
  })

  it('resultados das empresas dizem se a data é estimada', () => {
    const earnings = [{ holdingId: 'x', name: 'Apple', date: '2027-01-28', estimated: true }]
    const [e] = buildEvents(sources({ earnings }), days(2027, 1)).get('2027-01-28') ?? []
    expect([e.kind, e.title, e.to, e.detail?.includes('estimada')]).toEqual(['earnings', 'Resultados: Apple', '/investments/x', true])
  })

  it('lembretes e impostos aparecem primeiro', () => {
    const map = buildEvents(sources({
      transactions: [tx({ date: '2026-12-31T00:00:00Z' })],
      taxDates: [{ id: 'p', calendar: 0, tax: 'PPR', date: '2026-12-31', title: 'PPR', detail: null, sourceUrl: null }],
      reminders: [{ id: 'l', title: 'Seguro', notes: null, date: '2026-10-31', repeat: ReminderRepeat.Monthly, notifyDaysBefore: 0 }],
    }), days(2026, 12))
    expect(map.get('2026-12-31')?.map((e) => e.kind)).toEqual(['reminder', 'tax', 'payment'])
  })
})

describe('projectBalances', () => {
  const project = (over: object) =>
    projectBalances({ today: '2027-01-10', until: '2027-02-10', accounts, futureTransactions: [], recurring: [], ...over })

  it('sem nada pela frente mantém o saldo, a começar hoje', () => {
    const map = project({})
    expect([map.has('2027-01-09'), map.get('2027-01-10'), map.get('2027-02-10')]).toEqual([false, 1000, 1000])
  })

  it('não conta a dobrar um movimento futuro, que já está no saldo', () => {
    // 1000 já tem descontada a despesa de 200 marcada para dia 20
    const map = project({ futureTransactions: [tx({ amount: 200, date: '2027-01-20T00:00:00Z' })] })
    expect([map.get('2027-01-19'), map.get('2027-01-20')]).toEqual([1200, 1000])
  })

  it('um movimento posterior ao período também sai do saldo de partida', () => {
    expect(project({ futureTransactions: [tx({ amount: 200, date: '2027-03-01T00:00:00Z' })] }).get('2027-02-10')).toBe(1200)
  })

  it('recorrentes: só contam as posteriores a hoje', () => {
    const map = project({ recurring: [rec({ dayOfMonth: 10 }), rec({ id: 's', type: INCOME, amount: 500, dayOfMonth: 25 })] })
    expect([map.get('2027-01-10'), map.get('2027-01-25'), map.get('2027-02-10')]).toEqual([1000, 1500, 1400])
  })

  it('transferências só mexem no total quando saem das contas ativas', () => {
    const transfer = (destinationAccountId: string) =>
      project({ accounts: [{ id: 'a', balance: 600 }, { id: 'b', balance: 400 }], recurring: [rec({ type: TRANSFER, destinationAccountId, dayOfMonth: 15 })] }).get('2027-01-15')
    expect(transfer('b')).toBe(1000)
    expect(transfer('arquivada')).toBe(900)
  })
})
