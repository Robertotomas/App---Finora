import { describe, expect, it } from 'vitest'
import { nextYear } from './taxDate'

describe('nextYear', () => {
  it('mantém o dia, e o fim de fevereiro acompanha os anos bissextos', () => {
    expect(nextYear('2028-06-30')).toBe('2029-06-30')
    expect(nextYear('2027-02-28')).toBe('2028-02-29')
    expect(nextYear('2028-02-29')).toBe('2029-02-28')
    expect(nextYear('2027-02-20')).toBe('2028-02-20')
  })
})
