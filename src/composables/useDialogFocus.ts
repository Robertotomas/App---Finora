import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'

/** Diálogos abertos: só o de cima prende o foco (ex.: confirmação por cima de um formulário). */
const stack: HTMLElement[] = []

/**
 * Foco de um diálogo: ao abrir entra no painel, o Tab dá a volta dentro dele e, ao fechar, volta
 * ao elemento que o abriu. `el` é o painel (com `tabindex="-1"`); null = fechado.
 * `onEscape` é opcional (o BaseModal já trata do Esc).
 */
export function useDialogFocus(el: Ref<HTMLElement | null>, onEscape?: () => void) {
  let active: HTMLElement | null = null
  let opener: HTMLElement | null = null

  function onKeydown(e: KeyboardEvent) {
    if (!active || stack[stack.length - 1] !== active) return
    if (e.key === 'Escape' && onEscape && !e.defaultPrevented) {
      onEscape()
      return
    }
    if (e.key !== 'Tab') return
    const items = [...active.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((i) => i.getClientRects().length > 0)
    if (!items.length) {
      e.preventDefault()
      active.focus()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const current = document.activeElement
    const outside = !active.contains(current) || current === active
    if (e.shiftKey && (outside || current === first)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (outside || current === last)) {
      e.preventDefault()
      first.focus()
    }
  }

  function release() {
    if (!active) return
    stack.splice(stack.indexOf(active), 1)
    active = null
    document.removeEventListener('keydown', onKeydown)
    if (opener?.isConnected) opener.focus({ preventScroll: true })
    opener = null
  }

  watch(
    el,
    (panel) => {
      release()
      if (!panel) return
      opener = document.activeElement as HTMLElement | null
      active = panel
      stack.push(panel)
      document.addEventListener('keydown', onKeydown)
      // Um campo do próprio modal pode já ter pedido o foco.
      nextTick(() => {
        if (active === panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
      })
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(release)
}
