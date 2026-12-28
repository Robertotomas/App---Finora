import { describe, expect, it } from 'vitest'
import { householdDisplayName } from './householdName'

const ana = { firstName: 'Ana Rita' }
const rui = { firstName: 'Rui' }

describe('householdDisplayName', () => {
  it('por defeito usa o primeiro nome de cada membro', () => {
    expect(householdDisplayName('', [rui, ana])).toBe('Rui & Ana')
    expect(householdDisplayName("Rui's Household", [rui])).toBe('Rui')
  })
  it('respeita o nome escolhido', () => {
    expect(householdDisplayName('Casa da Praia', [rui, ana])).toBe('Casa da Praia')
  })
  it('sem membros carregados não inventa nada', () => {
    expect(householdDisplayName(null, [])).toBe('')
  })
})
