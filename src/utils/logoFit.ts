/**
 * Ajuste dos logos de marcas à nossa moldura (quadrado de cantos arredondados, fundo branco). Os logos vêm em
 * formatos diferentes e, sobretudo no modo escuro, notavam-se cantos brancos ou desenhos cortados:
 *  - círculo (MEO, Vodafone, GitHub) → recorta-se o círculo e o resto da moldura leva a cor da borda;
 *  - quadrado já arredondado (Duolingo, LinkedIn) → o mesmo, só nos cantos;
 *  - símbolo encostado à borda (Adidas, Slack) → margem, para a moldura não o cortar.
 * Os restantes ficam como estão.
 */
export interface LogoFit {
  /** Cor da moldura por trás do logo. */
  background?: string
  /** `clip-path` da imagem: o que fica de fora (cantos, fios brancos) mostra a cor da moldura. */
  clip?: string
  /** O logo precisa de margem interior. */
  padded?: boolean
}

type Rgba = [number, number, number, number]
type At = (x: number, y: number) => Rgba

const isEmpty = (p: Rgba) => p[3] < 60 || (p[0] > 243 && p[1] > 243 && p[2] > 243)
const near = (p: ArrayLike<number>, q: ArrayLike<number>, tolerance: number) =>
  [0, 1, 2].every((i) => Math.abs(p[i] - q[i]) <= tolerance)
const median = (pixels: Rgba[]) =>
  [0, 1, 2].map((i) => pixels.map((p) => p[i]).sort((a, b) => a - b)[pixels.length >> 1])
const rgb = (c: number[]) => `rgb(${c.join(', ')})`

function some(n: number, test: (x: number, y: number) => boolean): boolean {
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (test(x, y)) return true
  return false
}

function circleFit(at: At, n: number): LogoFit | null {
  const c = (n - 1) / 2

  // Raio: de fora para dentro, a partir do topo; aceita uma margem até ~8% do lado.
  let r = c
  while (r > c * 0.83 && (isEmpty(at(c, c - r)) || at(c, c - r)[3] < 250)) r -= 0.5
  if (r <= c * 0.83) return null

  // Há desenho fora do círculo (a seta da Volvo)? Então não é um círculo. Tolera-se um "™" (Starbucks).
  let outside = 0
  some(n, (x, y) => {
    const p = at(x, y)
    if (Math.hypot(x - c, y - c) > r + 2 && p[3] >= 60 && Math.min(p[0], p[1], p[2]) < 200) outside++ // linhas cinza-claro (Vans) não contam
    return false
  })
  if (outside > n * n * 0.005) return null

  // Quase toda a volta da mesma cor (o desenho pode chegar à borda: Vodafone, GitHub). Experimenta raios
  // vizinhos e fica com a cor mais carregada: num aro fino (Lufthansa) o contorno suavizado já vem misturado
  // com branco.
  let best: { color: number[]; radius: number } | null = null
  for (const radius of [r, r - 0.5, r - 1, r - 1.5, r - 2, r - 2.5, r - 3]) {
    const ring = Array.from({ length: 24 }, (_, i) => {
      const a = (i * Math.PI) / 12
      return at(c + radius * Math.sin(a), c - radius * Math.cos(a))
    })
    const color = median(ring)
    if (Math.min(...color) > 215) continue // quase branco: não se distingue da moldura normal
    if (ring.filter((p) => p[3] >= 200 && near(p, color, 24)).length < 20) continue
    const sum = color[0] + color[1] + color[2]
    if (!best || sum < best.color[0] + best.color[1] + best.color[2] - 30) best = { color, radius }
  }
  if (!best) return null
  const { color, radius } = best

  // Só um disco, sem nada dentro (Headspace): o próprio logo é o círculo, não se transforma num quadrado.
  const drawn = some(n, (x, y) => Math.hypot(x - c, y - c) < radius * 0.8 && (at(x, y)[3] < 200 || !near(at(x, y), color, 40)))
  if (!drawn) return null
  return { background: rgb(color), clip: `circle(${(((radius - 1.2) / n) * 100).toFixed(1)}%)` }
}

function tileFit(at: At, n: number): LogoFit | null {
  const depth = Math.max(1, Math.floor(n / 21))
  const range = Array.from({ length: n }, (_, i) => i)
  const sidesAt = (d: number) => [
    range.map((i) => at(i, d)),
    range.map((i) => at(i, n - 1 - d)),
    range.map((i) => at(d, i)),
    range.map((i) => at(n - 1 - d, i)),
  ]
  // Num círculo, a esta profundidade, cada lado só tem ~45% cheio.
  const sides = sidesAt(depth).map((side) => side.filter((p) => !isEmpty(p) && p[3] >= 200))
  if (sides.some((side) => side.length < n * 0.52)) return null

  const edge = sides.flat()
  const color = median(edge)
  // Bordas às cores (Mota-Engil): não há uma cor certa para os cantos. Os degradês suaves passam.
  if (edge.filter((p) => near(p, color, 70)).length < edge.length * 0.7) return null

  const corners = [at(1, 1), at(n - 2, 1), at(1, n - 2), at(n - 2, n - 2)]
  const thinLine = sidesAt(0).some((side) => side.filter(isEmpty).length > n * 0.5) // fio branco na borda (Strava)
  if (!thinLine && !corners.some(isEmpty)) return null // já enche a moldura
  return { background: rgb(color), clip: 'inset(4% round 24%)' }
}

function touchesEdge(at: At, n: number): boolean {
  const lo = 1
  const hi = n - 2
  if (![at(lo, lo), at(hi, lo), at(lo, hi), at(hi, hi)].every(isEmpty)) return false
  return some(n, (x, y) => (x === lo || x === hi || y === lo || y === hi) && !isEmpty(at(x, y)))
}

/** `data` = pixéis RGBA de uma imagem n×n. */
export function logoFit(data: Uint8ClampedArray, n: number): LogoFit {
  const at: At = (x, y) => {
    const i = (Math.round(y) * n + Math.round(x)) * 4
    return [data[i], data[i + 1], data[i + 2], data[i + 3]]
  }
  return circleFit(at, n) ?? tileFit(at, n) ?? (touchesEdge(at, n) ? { padded: true } : {})
}

const bySrc = new Map<string, LogoFit>()

/** Lê a imagem já carregada (tem de vir com CORS) e memoriza o resultado por URL. */
export function logoFitOf(img: HTMLImageElement): LogoFit {
  const known = bySrc.get(img.src)
  if (known) return known
  let fit: LogoFit = {}
  try {
    const n = 64
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = n
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (ctx) {
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, n, n)
      fit = logoFit(ctx.getImageData(0, 0, n, n).data, n)
    }
  } catch {
    /* canvas bloqueado (sem CORS): fica como está */
  }
  bySrc.set(img.src, fit)
  return fit
}
