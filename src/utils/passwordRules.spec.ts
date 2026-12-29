import { describe, expect, it } from 'vitest'
import { isPasswordValid, passwordRules } from './passwordRules'

describe('passwordRules', () => {
  it('exige 8 caracteres, maiúscula, minúscula e número', () => {
    expect(isPasswordValid('Abcdefg1')).toBe(true)
    expect(passwordRules('Abcde1')).toEqual({ minLength: false, hasUpper: true, hasLower: true, hasNumber: true })
    expect(isPasswordValid('abcdefg1')).toBe(false)
    expect(isPasswordValid('ABCDEFG1')).toBe(false)
    expect(isPasswordValid('Abcdefgh')).toBe(false)
  })
})
