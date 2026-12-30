import { computed, ref } from 'vue'
import {
  CALENDAR_COLORS,
  DEFAULT_COLORS,
  OWN_FILTERS,
  USEFUL_DATES,
  type CalendarColor,
  type CalendarFilter,
} from '@/components/calendar/calendarKinds'
import type { CalendarKind } from '@/utils/calendarEvents'

interface Saved {
  hidden: CalendarFilter[]
  /** Datas úteis escolhidas. */
  added: CalendarKind[]
  colors: Partial<Record<CalendarKind, CalendarColor>>
  /** Impostos desligados à parte, por calendário (`tax:IMI`). */
  hiddenTaxes: string[]
  panel: boolean
}

/** O saldo previsto fica escondido até a pessoa o ligar. */
const defaults = (): Saved => ({ hidden: ['balance'], added: ['tax', 'earnings'], colors: {}, hiddenTaxes: [], panel: true })

/** Lê as escolhas guardadas, ignorando o que não se reconhece (versões antigas ou dados estragados). */
export function parsePrefs(json: string | null): Saved {
  const base = defaults()
  try {
    const s = JSON.parse(json ?? '{}') ?? {}
    const known = new Set<string>([...OWN_FILTERS, ...USEFUL_DATES.map((u) => u.kind)])
    const list = <T extends string>(value: unknown, fallback: T[]) =>
      Array.isArray(value) ? value.filter((v): v is T => known.has(v)) : fallback
    return {
      hidden: list(s.hidden, base.hidden),
      added: list(s.added, base.added),
      colors: Object.fromEntries(
        Object.entries(s.colors ?? {}).filter(([k, c]) => k in DEFAULT_COLORS && (c as string) in CALENDAR_COLORS),
      ),
      hiddenTaxes: Array.isArray(s.hiddenTaxes) ? s.hiddenTaxes.filter((t: unknown) => typeof t === 'string') : [],
      panel: s.panel !== false,
    }
  } catch {
    return base
  }
}

/** Preferências do Calendário: o que se vê, as cores e as datas úteis. Guardadas neste browser, por utilizador. */
export function useCalendarPrefs(userId: string) {
  const key = `finora_calendar:${userId}`
  let stored: string | null = null
  try {
    stored = localStorage.getItem(key)
  } catch {
    /* armazenamento bloqueado: as escolhas valem só nesta visita */
  }
  const prefs = ref(parsePrefs(stored))

  function update(change: Partial<Saved>) {
    prefs.value = { ...prefs.value, ...change }
    try {
      localStorage.setItem(key, JSON.stringify(prefs.value))
    } catch {
      /* idem */
    }
  }

  const filters = computed<CalendarFilter[]>(() => [...OWN_FILTERS, ...USEFUL_DATES.map((u) => u.kind).filter((k) => prefs.value.added.includes(k))])
  const colorOf = (kind: CalendarKind): CalendarColor => prefs.value.colors[kind] ?? DEFAULT_COLORS[kind]
  /** Variáveis CSS para a raiz da página (`--kind-income`, …), usadas por `kindColor`. */
  const cssVars = computed(() =>
    Object.fromEntries((Object.keys(DEFAULT_COLORS) as CalendarKind[]).map((k) => [`--kind-${k}`, `var(--cal-${colorOf(k)})`])),
  )

  return {
    prefs,
    filters,
    colorOf,
    cssVars,
    update,
    toggle: (f: CalendarFilter) =>
      update({ hidden: prefs.value.hidden.includes(f) ? prefs.value.hidden.filter((x) => x !== f) : [...prefs.value.hidden, f] }),
    // O saldo previsto não é um evento: "só este" e "todos" deixam-no como a pessoa o tinha.
    showOnly: (f: CalendarFilter) =>
      update({ hidden: filters.value.filter((x) => x !== f && (x !== 'balance' || prefs.value.hidden.includes(x))) }),
    showAll: () => update({ hidden: prefs.value.hidden.filter((x) => x === 'balance') }),
    setColor: (kind: CalendarKind, color: CalendarColor) => update({ colors: { ...prefs.value.colors, [kind]: color } }),
    isTaxShown: (kind: CalendarKind, tax: string) => !prefs.value.hiddenTaxes.includes(`${kind}:${tax}`),
    toggleTax: (kind: CalendarKind, tax: string) => {
      const id = `${kind}:${tax}`
      const list = prefs.value.hiddenTaxes
      update({ hiddenTaxes: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] })
    },
    /** Acrescentar mostra logo; retirar também limpa o "escondido", para voltar visível. */
    toggleAdded: (kind: CalendarKind) =>
      update({
        added: prefs.value.added.includes(kind) ? prefs.value.added.filter((k) => k !== kind) : [...prefs.value.added, kind],
        hidden: prefs.value.hidden.filter((x) => x !== kind),
      }),
  }
}
