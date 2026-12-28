import type { BrokerId } from './types'

/**
 * Guia "como obter o ficheiro" de cada corretora, mostrado no passo de escolha do ImportStatementModal.
 * Passos confirmados em dez/2026 (páginas de ajuda oficiais ou guias de terceiros); as corretoras mudam
 * os menus com frequência — rever aqui quando um utilizador disser que já não encontra a opção.
 */
export interface ExportGuide {
  id: Exclude<BrokerId, 'generic'> | 'other'
  label: string
  /** Domínio para o logo; vazio = ícone genérico. */
  domain: string
  steps: string[]
  /** O que costuma correr mal ou faltar. */
  note?: string
}

export const EXPORT_GUIDES: ExportGuide[] = [
  {
    id: 'xtb',
    label: 'XTB',
    domain: 'xtb.com',
    steps: [
      'Entre na XTB no computador e abra o separador “Histórico da conta”.',
      'Escolha “Operações em numerário”.',
      'Em “De” e “Para”, indique o período, desde a abertura da conta até hoje, e deixe todos os tipos.',
      'Clique em “Exportar” e guarde o ficheiro.',
    ],
    note: 'As “Posições fechadas” não servem: só as “Operações em numerário” trazem compras, vendas, depósitos e dividendos.',
  },
  {
    id: 'trading212',
    label: 'Trading 212',
    domain: 'trading212.com',
    steps: [
      'Abra o menu ☰ e escolha Histórico (“History”).',
      'Toque no ícone de exportar.',
      'Escolha o período e selecione ordens, transações e dividendos.',
      'Confirme e descarregue o ficheiro.',
    ],
    note: 'Cada ficheiro cobre no máximo 1 ano. Exporte um por ano e selecione-os todos de uma vez: os repetidos são ignorados.',
  },
  {
    id: 'degiro',
    label: 'DEGIRO',
    domain: 'degiro.com',
    steps: [
      'Entre na DEGIRO no computador e abra a Caixa de entrada (“Inbox”), no menu lateral.',
      'Escolha Transações (“Transactions”) e indique o período, desde a primeira compra até hoje.',
      'Clique em Exportar e escolha CSV.',
      'Repita com o Extrato de conta (“Account statement”).',
    ],
    note: 'São dois ficheiros: Transações traz as compras e vendas; Extrato de conta traz os depósitos e dividendos. Selecione os dois de uma vez.',
  },
  {
    id: 'ibkr',
    label: 'Interactive Brokers',
    domain: 'interactivebrokers.com',
    steps: [
      'Entre no Client Portal e abra “Performance & Reports” → “Statements”.',
      'Escolha o extrato “Activity” e o período.',
      'Escolha o formato CSV e clique em “Download”.',
    ],
    note: 'O extrato tem de estar em inglês para ser reconhecido.',
  },
  {
    id: 'revolut',
    label: 'Revolut',
    domain: 'revolut.com',
    steps: [
      'Na app, abra Investir e entre em Ações (“Stocks”).',
      'Toque em ⋯ (Mais) e escolha Extratos ou Documentos.',
      'Escolha Extrato de conta (“Account statement”).',
      'Selecione Excel, indique o período e descarregue.',
    ],
    note: 'Tem de ser o extrato da conta de ações, não o da conta corrente. O PDF não é suportado.',
  },
  {
    id: 'tradeRepublic',
    label: 'Trade Republic',
    domain: 'traderepublic.com',
    steps: [
      'Na app, abra o seu perfil, no canto superior direito.',
      'Escolha Extratos (“Statements”) → Exportação de transações (“Transactions export”).',
      'Indique o período e toque em Criar.',
      'Guarde o ficheiro.',
    ],
    note: 'Se só vir a opção em PDF, atualize a app ou experimente no site.',
  },
  {
    id: 'etoro',
    label: 'eToro',
    domain: 'etoro.com',
    steps: [
      'Entre na eToro no computador e abra Definições (“Settings”) → Conta (“Account”).',
      'Em Extrato de conta (“Account Statement”), clique em Ver (“View”).',
      'Escolha o período, desde a abertura da conta, e clique em Criar (“Create”).',
      'Descarregue no botão XLS, no canto superior direito.',
    ],
    note: 'CFD e cripto contam só para os fundos livres, não aparecem como posições.',
  },
  {
    id: 'saxo',
    label: 'Saxo',
    domain: 'home.saxo',
    steps: [
      'Entre no SaxoTraderGO ou no SaxoInvestor e abra Carteira (“Portfolio”) → Conta (“Account”).',
      'Abra as Transações (“Transactions”) e indique o período, desde o primeiro depósito.',
      'Clique em Exportar e escolha Excel.',
    ],
  },
  {
    id: 'scalable',
    label: 'Scalable Capital',
    domain: 'scalable.capital',
    steps: [
      'Entre na Scalable Capital no computador e abra as Transações.',
      'Selecione todas as transações e exporte para CSV.',
    ],
    note: 'A exportação pode depender do seu plano na Scalable (PRIME ou PRIME+).',
  },
  {
    id: 'other',
    label: 'Outra corretora',
    domain: '',
    steps: [
      'Na sua corretora, procure Histórico, Extratos ou Transações.',
      'Escolha o período completo e exporte em Excel ou CSV.',
      'Carregue o ficheiro aqui: se não o reconhecermos, pedimos-lhe que indique as colunas.',
    ],
    note: 'O ficheiro tem de trazer pelo menos a data, o ativo, a quantidade e o preço (ou o total).',
  },
]
