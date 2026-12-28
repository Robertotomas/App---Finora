/**
 * Tradução PT/EN.
 *
 * O texto em português É a chave: escreve-se `tr('Guardar')` e o inglês vive em `en.ts`. Sem tradução,
 * mostra-se o português (e o `i18n.spec.ts` falha, para não ficar esquecida).
 *  - Valores: `tr('Faltam {0}', [valor])`.
 *  - A mesma palavra com dois sentidos: acrescentar `##contexto` ('Ativo##estado'), que nunca é mostrado.
 *
 * O idioma é fixo durante a vida da página: mudar de idioma recarrega-a. Por isso `tr` pode ser usado em
 * constantes de módulo (rótulos de categorias, meses…), sem reatividade.
 */
export type Lang = 'pt' | 'en'

const LANG_KEY = 'finora_lang'
/** Escolhido sem sessão iniciada: ao entrar passa para a conta, em vez de ser substituído pelo dela. */
const PENDING_KEY = 'finora_lang_pending'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // testes (node) ou armazenamento bloqueado
  }
}

const isLang = (v: unknown): v is Lang => v === 'pt' || v === 'en'

/** Idioma da conta com sessão iniciada (vem no utilizador guardado pelo auth store). */
function accountLang(): Lang | null {
  try {
    const value = JSON.parse(read('user') ?? 'null')?.language
    return isLang(value) ? value : null
  } catch {
    return null
  }
}

function detect(): Lang {
  const saved = read(LANG_KEY)
  const account = accountLang()
  if (account && !read(PENDING_KEY)) return account
  if (isLang(saved)) return saved
  // Quem já usava a app antes de haver idiomas continua em português.
  if (typeof navigator === 'undefined' || typeof window === 'undefined' || read('user')) return 'pt'
  return navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export const lang: Lang = detect()
/** Locale para Intl/datas. en-IE: inglês com € e datas dia/mês, como os campos da app. */
export const LOCALE = lang === 'en' ? 'en-IE' : 'pt-PT'
export const DECIMAL = lang === 'en' ? '.' : ','

let dictionary: Record<string, string> = {}

/** Carrega o dicionário. Tem de terminar antes de importar qualquer módulo que use `tr` (ver main.ts). */
export async function loadMessages(): Promise<void> {
  if (typeof document !== 'undefined') document.documentElement.lang = lang === 'en' ? 'en' : 'pt-PT'
  if (lang === 'en') dictionary = (await import('./en')).default
}

export function tr(key: string, params?: readonly unknown[]): string {
  const text = dictionary[key] ?? key.replace(/##.*$/, '')
  return params ? text.replace(/\{(\d+)\}/g, (_, i) => String(params[Number(i)] ?? '')) : text
}

/** Guarda o idioma neste browser. `pending`: a conta ainda não sabe (sem sessão ou servidor indisponível). */
export function rememberLanguage(next: Lang, pending: boolean): void {
  localStorage.setItem(LANG_KEY, next)
  if (pending) localStorage.setItem(PENDING_KEY, '1')
  else localStorage.removeItem(PENDING_KEY)
}

/** Escolha ainda por gravar na conta, ou null. */
export function pendingLanguage(): Lang | null {
  return read(PENDING_KEY) ? lang : null
}
