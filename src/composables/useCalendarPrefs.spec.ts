import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parsePrefs, useCalendarPrefs } from './useCalendarPrefs'

describe('useCalendarPrefs', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
  })

  it('por defeito esconde o saldo previsto e traz impostos e resultados', () => {
    expect(parsePrefs(null)).toEqual({ hidden: ['balance'], added: ['tax', 'earnings'], colors: {}, hiddenTaxes: [], panel: true })
  })

  it('respeita o que já estava guardado e ignora o que não conhece', () => {
    expect(parsePrefs('{"hidden":[],"panel":false}')).toMatchObject({ hidden: [], added: ['tax', 'earnings'], panel: false })
    expect(parsePrefs('{"hidden":["x","tax"],"colors":{"tax":"red","goal":"x","y":"red"}}')).toMatchObject({ hidden: ['tax'], colors: { tax: 'red' } })
    expect(parsePrefs('{estragado').hidden).toEqual(['balance'])
    expect(parsePrefs('null').hidden).toEqual(['balance'])
  })

  it('mostrar só um, mostrar todos, e guarda por utilizador', () => {
    const p = useCalendarPrefs('u1')
    p.showOnly('goal')
    expect(p.filters.value.filter((f) => !p.prefs.value.hidden.includes(f))).toEqual(['goal'])
    expect(useCalendarPrefs('u1').prefs.value.hidden).toEqual(p.prefs.value.hidden)
    expect(useCalendarPrefs('u2').prefs.value.hidden).toEqual(['balance'])
    p.showAll()
    expect(p.prefs.value.hidden).toEqual(['balance']) // continua como estava
    p.toggle('balance')
    p.showOnly('goal')
    expect(p.prefs.value.hidden).not.toContain('balance')
    p.showAll()
    expect(p.prefs.value.hidden).toEqual([])
  })

  it('cada imposto desliga-se à parte, só no seu calendário', () => {
    const p = useCalendarPrefs('u1')
    p.toggleTax('tax', 'IRS')
    expect([p.isTaxShown('tax', 'IRS'), p.isTaxShown('tax', 'IMI'), p.isTaxShown('selfemployed', 'IRS')]).toEqual([false, true, true])
    expect(useCalendarPrefs('u1').isTaxShown('tax', 'IRS')).toBe(false)
    p.toggleTax('tax', 'IRS')
    expect(p.isTaxShown('tax', 'IRS')).toBe(true)
  })

  it('uma data útil retirada e acrescentada volta visível', () => {
    const p = useCalendarPrefs('u1')
    p.toggle('tax')
    p.toggleAdded('tax')
    expect(p.filters.value).not.toContain('tax')
    p.toggleAdded('tax')
    expect([p.filters.value.includes('tax'), p.prefs.value.hidden.includes('tax')]).toEqual([true, false])
  })

  it('a cor escolhida passa para a variável da página', () => {
    const p = useCalendarPrefs('u1')
    p.setColor('income', 'violet')
    expect([p.cssVars.value['--kind-income'], p.cssVars.value['--kind-payment']]).toEqual(['var(--cal-violet)', 'var(--cal-red)'])
  })
})
