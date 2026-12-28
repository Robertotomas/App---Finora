import { describe, it, expect } from 'vitest'
import { ADAPTERS } from './detect'
import { EXPORT_GUIDES } from './exportGuides'

describe('EXPORT_GUIDES', () => {
  it('todas as corretoras reconhecidas têm guia (sem repetições)', () => {
    const ids = EXPORT_GUIDES.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const a of ADAPTERS) expect(ids).toContain(a.id)
  })
})
