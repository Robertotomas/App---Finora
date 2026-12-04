<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { logoDevTickerUrl, logoDevUrl, logoDevEnabled } from '@/types/brandLogos'
import { InstrumentType, instrumentBrandDomain, etfTickerDomain } from '@/types/investment'

const props = withDefaults(
  defineProps<{
    symbol: string
    name?: string
    type?: InstrumentType
    /** Domínio da marca já resolvido (Logo.dev backend) — prioritário sobre o mapa/ticker. */
    domain?: string | null
    size?: number
  }>(),
  { size: 32, name: '', type: undefined, domain: null },
)

const idx = ref(0)

// Fontes candidatas, por ordem:
//  - ETF/Fundo: logo do EMISSOR (Vanguard, iShares...) — o ticker dá muitas vezes o logo errado.
//  - Ação/Outro: logo por TICKER.
// Iniciais como fallback final.
const candidates = computed<string[]>(() => {
  if (!logoDevEnabled() || !props.symbol) return []
  const list: string[] = []
  // 1) Domínio resolvido no backend (Logo.dev search) — prioritário.
  if (props.domain) list.push(logoDevUrl(props.domain))
  // 2) Mapa curado (ETF → emissor pelo nome; ação → empresa).
  const mapped = props.type !== undefined ? instrumentBrandDomain(props.name, props.type) : null
  if (mapped && mapped !== props.domain) list.push(logoDevUrl(mapped))
  // 2b) ETF: emissor pelo TICKER (o nome importado costuma ser só o ticker, ex.: "VUAA").
  if (props.type === InstrumentType.Etf) {
    const td = etfTickerDomain(props.symbol)
    if (td && td !== props.domain && td !== mapped) list.push(logoDevUrl(td))
  }
  // 3) Ações: logo por ticker como reserva (bom para EUA). ETFs não, para evitar logos errados.
  if (props.type !== InstrumentType.Etf) list.push(logoDevTickerUrl(props.symbol))
  return list
})

const currentSrc = computed(() => (idx.value < candidates.value.length ? candidates.value[idx.value] : ''))
const showImg = computed(() => !!currentSrc.value)

function onError() {
  idx.value += 1
}

/*
 * Logos de dois tipos: "mosaico" (fundo opaco até à borda — AMD, NVDA, TSLA) e "símbolo" (fundo
 * transparente com o desenho a tocar na borda — Google, Apple, Mastercard, PLTR). Os cantos
 * arredondados cortavam os do 2.º tipo, por isso estes levam margem interior. Deteta-se pelos cantos
 * transparentes (canvas; o Logo.dev responde com CORS). Resultado memorizado por URL.
 */
const transparentBySrc = new Map<string, boolean>()
const padded = ref(false)

function onLoad(e: Event) {
  const img = e.target as HTMLImageElement
  const src = currentSrc.value
  const known = transparentBySrc.get(src)
  if (known !== undefined) { padded.value = known; return }
  let transparent = false
  try {
    const n = 32
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = n
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (ctx) {
      ctx.drawImage(img, 0, 0, n, n)
      const { data } = ctx.getImageData(0, 0, n, n)
      // cantos (1 px para dentro) — basta um transparente para ser "símbolo"
      const corners = [[1, 1], [n - 2, 1], [1, n - 2], [n - 2, n - 2]]
      transparent = corners.some(([x, y]) => data[(y * n + x) * 4 + 3] < 200)
    }
  } catch {
    transparent = false // canvas bloqueado (sem CORS): fica como está
  }
  transparentBySrc.set(src, transparent)
  padded.value = transparent
}

const initials = computed(() => (props.symbol || '?').slice(0, 2).toUpperCase())
const bg = computed(() => {
  const palette = ['#075E46', '#2563eb', '#db2777', '#ca8a04', '#0891b2', '#7c3aed', '#dc2626', '#0d9488']
  let h = 0
  for (const ch of props.symbol || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return palette[h % palette.length]
})

watch(
  () => [props.symbol, props.name, props.type, props.domain],
  () => (idx.value = 0),
)
watch(currentSrc, (s) => { padded.value = transparentBySrc.get(s) ?? false })
</script>

<template>
  <span
    class="inst-logo"
    :class="{ 'inst-logo--padded': showImg && padded }"
    :style="{
      width: size + 'px',
      height: size + 'px',
      borderRadius: Math.round(size * 0.26) + 'px',
      '--logo-pad': Math.round(size * 0.14) + 'px',
    }"
  >
    <img
      v-if="showImg"
      :key="currentSrc"
      :src="currentSrc"
      :width="size"
      :height="size"
      alt=""
      loading="lazy"
      crossorigin="anonymous"
      @error="onError"
      @load="onLoad"
    />
    <span v-else class="inst-logo-fallback" :style="{ background: bg, fontSize: Math.round(size * 0.36) + 'px' }">
      {{ initials }}
    </span>
  </span>
</template>

<style scoped>
.inst-logo {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--color-surface-muted);
}

/* contorno subtil por cima da imagem (logos brancos não se perdem no cartão) */
.inst-logo::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--color-border-subtle);
  pointer-events: none;
}

.inst-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  /* fundo claro fixo: logos pretos/transparentes (ex.: PLTR) ficam visíveis no modo escuro */
  background: var(--color-logo-bg);
}

/* Logo "símbolo" (fundo transparente): margem interior para os cantos arredondados não o cortarem. */
.inst-logo--padded {
  background: var(--color-logo-bg);
}
.inst-logo--padded img {
  box-sizing: border-box;
  padding: var(--logo-pad);
}

.inst-logo-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #fff; /* sobre a cor de dados do fallback */
  font-weight: var(--weight-bold);
  letter-spacing: -0.02em;
}
</style>
