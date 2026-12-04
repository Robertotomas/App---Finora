import { describe, expect, it } from 'vitest'
import {
  addMonths,
  recurringCanSplitAt,
  recurringDefaultApplyFrom,
  recurringHasFinancialChanges,
  type RecurringFinancialFields
} from './recurringTransaction'

// Espelho de RecurringSplitTests (backend): "aplicar a alteração a partir de um mês".

describe('addMonths', () => {
  it('avança e recua com viragem de ano', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
    expect(addMonths({ year: 2026, month: 5 }, 0)).toEqual({ year: 2026, month: 5 })
  })
})

describe('recurringCanSplitAt', () => {
  const r = { startYear: 2026, startMonth: 1, endYear: 2027, endMonth: 3 }

  it('verdadeiro no meio da vida da recorrente', () => {
    expect(recurringCanSplitAt(r, 2026, 12)).toBe(true)
    expect(recurringCanSplitAt(r, 2026, 2)).toBe(true)
  })

  it('falso no mês em que começou, antes de começar ou depois de terminar (fim exclusivo)', () => {
    expect(recurringCanSplitAt(r, 2026, 1)).toBe(false)
    expect(recurringCanSplitAt(r, 2025, 12)).toBe(false)
    expect(recurringCanSplitAt(r, 2027, 3)).toBe(false)
    expect(recurringCanSplitAt(r, 2027, 5)).toBe(false)
  })

  it('sem fim: qualquer mês depois do início', () => {
    expect(recurringCanSplitAt({ startYear: 2024, startMonth: 6 }, 2030, 1)).toBe(true)
  })
})

describe('recurringDefaultApplyFrom', () => {
  it('este mês quando o pagamento ainda não aconteceu', () => {
    expect(recurringDefaultApplyFrom({ dayOfMonth: 25 }, new Date(2026, 11, 4))).toEqual({ year: 2026, month: 12 })
  })

  it('próximo mês quando o pagamento deste mês já aconteceu (incl. o próprio dia)', () => {
    expect(recurringDefaultApplyFrom({ dayOfMonth: 25 }, new Date(2026, 11, 28))).toEqual({ year: 2027, month: 1 })
    expect(recurringDefaultApplyFrom({ dayOfMonth: 4 }, new Date(2026, 11, 4))).toEqual({ year: 2027, month: 1 })
  })

  it('sem dia (antigas = dia 1): já aconteceu', () => {
    expect(recurringDefaultApplyFrom({ dayOfMonth: null }, new Date(2026, 5, 10))).toEqual({ year: 2026, month: 7 })
  })

  it('dia 31 em meses curtos usa o último dia', () => {
    // fevereiro 2027 tem 28 dias: a 20/02 ainda não passou o "dia 31" (= 28)
    expect(recurringDefaultApplyFrom({ dayOfMonth: 31 }, new Date(2027, 1, 20))).toEqual({ year: 2027, month: 2 })
    expect(recurringDefaultApplyFrom({ dayOfMonth: 31 }, new Date(2027, 1, 28))).toEqual({ year: 2027, month: 3 })
  })
})

describe('recurringHasFinancialChanges', () => {
  const base: RecurringFinancialFields = {
    accountId: 'a', type: 1, category: 10, amount: 9.99,
    destinationAccountId: null, responsibleUserId: null,
    frequency: 0, annualMonth: null, dayOfMonth: 5
  }

  it('sem mudanças → falso (undefined e vazio contam como nada)', () => {
    expect(recurringHasFinancialChanges(base, { ...base, destinationAccountId: undefined, responsibleUserId: '' })).toBe(false)
  })

  it('montante, conta, categoria, frequência, dia ou responsável → verdadeiro', () => {
    expect(recurringHasFinancialChanges(base, { ...base, amount: 12.99 })).toBe(true)
    expect(recurringHasFinancialChanges(base, { ...base, accountId: 'b' })).toBe(true)
    expect(recurringHasFinancialChanges(base, { ...base, category: 11 })).toBe(true)
    expect(recurringHasFinancialChanges(base, { ...base, frequency: 1 })).toBe(true)
    expect(recurringHasFinancialChanges(base, { ...base, dayOfMonth: 6 })).toBe(true)
    expect(recurringHasFinancialChanges(base, { ...base, responsibleUserId: 'u1' })).toBe(true)
  })

  it('dia null equivale a dia 1', () => {
    expect(recurringHasFinancialChanges({ ...base, dayOfMonth: null }, { ...base, dayOfMonth: 1 })).toBe(false)
  })
})
