import { computed, nextTick, onMounted, ref, useId, type Ref } from 'vue'

/**
 * Teclado e leitores de ecrã para os dropdowns próprios (`BaseSelect`, `CategorySelect`), que substituem
 * o `<select>` nativo: setas, Home/End, Enter/Espaço, Esc, Tab e escrever a primeira letra.
 * O foco fica sempre no botão; a opção atual é indicada por `aria-activedescendant`.
 */
export function useListbox(opts: {
  root: Ref<HTMLElement | null>
  open: Ref<boolean>
  labels: () => string[]
  selectedIndex: () => number
  openMenu: () => unknown
  closeMenu: () => void
  selectAt: (index: number) => void
}) {
  const listId = `lb-${useId()}`
  const activeIndex = ref(-1)
  const optionId = (i: number) => `${listId}-${i}`
  const activeId = computed(() => (opts.open.value && activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined))

  // Nome do campo: o rótulo visível do grupo de formulário onde está (não há <label for> possível num botão próprio).
  const fieldLabel = ref('')
  onMounted(() => {
    const label = opts.root.value?.closest('.form-group, .field')?.querySelector('label, .field-label')
    fieldLabel.value = label?.textContent?.replace('*', '').trim() ?? ''
  })

  function setActive(i: number) {
    const n = opts.labels().length
    if (!n) return
    activeIndex.value = Math.max(0, Math.min(n - 1, i))
    nextTick(() => document.getElementById(optionId(activeIndex.value))?.scrollIntoView({ block: 'nearest' }))
  }

  function show() {
    opts.openMenu()
    setActive(Math.max(0, opts.selectedIndex()))
  }

  let typed = ''
  let typedAt = 0
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  function typeAhead(char: string) {
    typed = Date.now() - typedAt < 700 ? typed + char : char
    typedAt = Date.now()
    const i = opts.labels().findIndex((l) => plain(l).startsWith(plain(typed)))
    if (i >= 0) setActive(i)
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const isChar = e.key.length === 1 && e.key !== ' '
    if (!opts.open.value) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) || isChar) {
        e.preventDefault()
        show()
        if (isChar) typeAhead(e.key)
      }
      return
    }
    if (e.key === 'Tab') return opts.closeMenu()
    if (e.key === 'ArrowDown') setActive(activeIndex.value + 1)
    else if (e.key === 'ArrowUp') setActive(activeIndex.value - 1)
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(opts.labels().length - 1)
    else if (e.key === 'Escape') opts.closeMenu() // preventDefault abaixo: não fecha também o modal
    else if (e.key === 'Enter' || e.key === ' ') {
      if (activeIndex.value >= 0) opts.selectAt(activeIndex.value)
    } else if (isChar) typeAhead(e.key)
    else return
    e.preventDefault()
  }

  return { listId, optionId, activeIndex, activeId, fieldLabel, onKeydown }
}
