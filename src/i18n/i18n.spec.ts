import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import en from './en'
import { tr } from './index'

const SRC = join(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name)
    if (f.isDirectory()) return f.name === 'i18n' ? [] : sourceFiles(path)
    return /\.(vue|ts)$/.test(f.name) && !f.name.endsWith('.spec.ts') ? [path] : []
  })
}

/** Chaves usadas em `tr('…')`, já sem os escapes de JS e de atributos HTML. */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>()
  for (const file of sourceFiles(SRC)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) {
      const key = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\\n/g, '\n').replace(/\\(.)/g, '$1')
      keys.set(key, file)
    }
  }
  return keys
}

/** Usadas através de variáveis (rótulos dos períodos dos gráficos: `tr(p)`). */
const DYNAMIC = ['1A', '5A', 'Tudo']
const placeholders = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort()

describe('i18n', () => {
  const used = usedKeys()

  it('todos os textos têm tradução em inglês', () => {
    expect([...used.keys(), ...DYNAMIC].filter((k) => !(k in en))).toEqual([])
  })

  it('não há traduções órfãs', () => {
    expect(Object.keys(en).filter((k) => !used.has(k) && !DYNAMIC.includes(k))).toEqual([])
  })

  it('as traduções usam os mesmos {n} do original', () => {
    expect(Object.entries(en).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join())).toEqual([])
  })

  it('tr: português por defeito, substitui valores e esconde o ##contexto', () => {
    expect(tr('Faltam {0}', ['5 €'])).toBe('Faltam 5 €')
    expect(tr('Ativo##estado')).toBe('Ativo')
  })
})
