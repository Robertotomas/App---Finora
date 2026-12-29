import { describe, expect, it } from 'vitest'
import { logoFit } from './logoFit'

const N = 64
const C = (N - 1) / 2
type Rgba = [number, number, number, number]
const BLUE: Rgba = [46, 38, 255, 255]
const RED: Rgba = [220, 30, 30, 255]
const WHITE: Rgba = [255, 255, 255, 255]
const NONE: Rgba = [0, 0, 0, 0]

function fit(pixel: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data.set(pixel(x, y), (y * N + x) * 4)
  return logoFit(data, N)
}
const dist = (x: number, y: number) => Math.hypot(x - C, y - C)
const rounded = (x: number, y: number) => {
  const d = (v: number) => Math.max(13 - v, v - (N - 14), 0)
  return Math.hypot(d(x), d(y)) <= 13
}

describe('logoFit — círculos', () => {
  const circle = { background: 'rgb(46, 38, 255)', clip: expect.stringMatching(/^circle\(/) }

  it('cantos transparentes (MEO), com margem (Vodafone) ou brancos opacos (Vans) → recorta e pinta', () => {
    expect(fit((x, y) => (dist(x, y) < 10 ? WHITE : dist(x, y) <= 32 ? BLUE : NONE))).toEqual(circle)
    expect(fit((x, y) => (dist(x, y) < 10 ? WHITE : dist(x, y) <= 29 ? BLUE : NONE))).toEqual(circle)
    expect(fit((x, y) => (dist(x, y) < 10 ? WHITE : dist(x, y) <= 32 ? BLUE : WHITE))).toEqual(circle)
  })
  it('desenho transparente por dentro (GitHub) → também', () => {
    expect(fit((x, y) => (dist(x, y) < 18 ? NONE : dist(x, y) <= 32 ? BLUE : NONE))).toEqual(circle)
  })
  it('desenho fora do círculo (Volvo), às cores ou só um disco (Headspace) → não se pinta', () => {
    expect(fit((x, y) => (x > 50 && y < 12 ? BLUE : dist(x, y) < 24 ? NONE : dist(x, y) <= 32 ? BLUE : NONE)).background).toBeUndefined()
    expect(fit((x, y) => (dist(x, y) <= 32 ? (x < C ? BLUE : RED) : NONE)).background).toBeUndefined()
    expect(fit((x, y) => (dist(x, y) <= 30 ? BLUE : WHITE)).background).toBeUndefined()
  })
})

describe('logoFit — quadrados', () => {
  it('cantos já arredondados (Duolingo), mesmo com letras transparentes (Temu) → pinta os cantos', () => {
    const tile = { background: 'rgb(46, 38, 255)', clip: expect.stringMatching(/^inset\(/) }
    expect(fit((x, y) => (rounded(x, y) ? BLUE : NONE))).toEqual(tile)
    expect(fit((x, y) => (rounded(x, y) && dist(x, y) > 10 ? BLUE : NONE))).toEqual(tile)
  })
  it('fio branco na borda (Strava) → tapa-o', () => {
    expect(fit((_, y) => (y === 0 ? WHITE : BLUE)).background).toBe('rgb(46, 38, 255)')
  })
  it('quadrado cheio → fica como está; bordas às cores (Mota-Engil) → não inventa uma cor', () => {
    expect(fit(() => BLUE)).toEqual({})
    expect(fit((x, y) => (!rounded(x, y) ? NONE : x < C === y < C ? BLUE : RED)).background).toBeUndefined()
  })
})

describe('logoFit — símbolos', () => {
  it('encostado à borda (Adidas) → margem; com margem própria (Udemy) → nada', () => {
    expect(fit((_, y) => (y > 20 && y < 40 ? BLUE : NONE))).toEqual({ padded: true })
    expect(fit((x, y) => (dist(x, y) < 16 ? BLUE : NONE))).toEqual({})
  })
})
