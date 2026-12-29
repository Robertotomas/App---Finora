import type { ObjectDirective } from 'vue'

type El = HTMLElement & { _scrollFocus?: ResizeObserver }

/**
 * `v-scroll-focus`: um contentor com scroll horizontal (tabelas em ecrãs estreitos) só se percorre com o
 * teclado se receber foco. Só fica focável quando o conteúdo não cabe, para não criar paragens inúteis do Tab.
 */
export const vScrollFocus: ObjectDirective<El> = {
  mounted(el) {
    const update = () => {
      if (el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0
      else el.removeAttribute('tabindex')
    }
    el._scrollFocus = new ResizeObserver(update)
    el._scrollFocus.observe(el)
    if (el.firstElementChild) el._scrollFocus.observe(el.firstElementChild)
    update()
  },
  unmounted(el) {
    el._scrollFocus?.disconnect()
  },
}
