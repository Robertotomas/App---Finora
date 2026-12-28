import { loadMessages } from './i18n'

// O dicionário tem de estar carregado antes da app: há textos traduzidos em constantes de módulo.
// Se falhar (ex.: sem rede), a app arranca na mesma, em português.
loadMessages()
  .catch(() => {})
  .then(() => import('./bootstrap'))
