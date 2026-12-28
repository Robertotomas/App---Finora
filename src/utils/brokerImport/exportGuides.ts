import { tr } from '@/i18n'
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
      tr('Entre na XTB no computador e abra o separador “Histórico da conta”.'),
      tr('Escolha “Operações em numerário”.'),
      tr('Em “De” e “Para”, indique o período, desde a abertura da conta até hoje, e deixe todos os tipos.'),
      tr('Clique em “Exportar” e guarde o ficheiro.'),
    ],
    note: tr('As “Posições fechadas” não servem: só as “Operações em numerário” trazem compras, vendas, depósitos e dividendos.'),
  },
  {
    id: 'trading212',
    label: 'Trading 212',
    domain: 'trading212.com',
    steps: [
      tr('Abra o menu ☰ e escolha Histórico (“History”).'),
      tr('Toque no ícone de exportar.'),
      tr('Escolha o período e selecione ordens, transações e dividendos.'),
      tr('Confirme e descarregue o ficheiro.'),
    ],
    note: tr('Cada ficheiro cobre no máximo 1 ano. Exporte um por ano e selecione-os todos de uma vez: os repetidos são ignorados.'),
  },
  {
    id: 'degiro',
    label: 'DEGIRO',
    domain: 'degiro.com',
    steps: [
      tr('Entre na DEGIRO no computador e abra a Caixa de entrada (“Inbox”), no menu lateral.'),
      tr('Escolha Transações (“Transactions”) e indique o período, desde a primeira compra até hoje.'),
      tr('Clique em Exportar e escolha CSV.'),
      tr('Repita com o Extrato de conta (“Account statement”).'),
    ],
    note: tr('São dois ficheiros: Transações traz as compras e vendas; Extrato de conta traz os depósitos e dividendos. Selecione os dois de uma vez.'),
  },
  {
    id: 'ibkr',
    label: 'Interactive Brokers',
    domain: 'interactivebrokers.com',
    steps: [
      tr('Entre no Client Portal e abra “Performance & Reports” → “Statements”.'),
      tr('Escolha o extrato “Activity” e o período.'),
      tr('Escolha o formato CSV e clique em “Download”.'),
    ],
    note: tr('O extrato tem de estar em inglês para ser reconhecido.'),
  },
  {
    id: 'revolut',
    label: 'Revolut',
    domain: 'revolut.com',
    steps: [
      tr('Na app, abra Investir e entre em Ações (“Stocks”).'),
      tr('Toque em ⋯ (Mais) e escolha Extratos ou Documentos.'),
      tr('Escolha Extrato de conta (“Account statement”).'),
      tr('Selecione Excel, indique o período e descarregue.'),
    ],
    note: tr('Tem de ser o extrato da conta de ações, não o da conta corrente. O PDF não é suportado.'),
  },
  {
    id: 'tradeRepublic',
    label: 'Trade Republic',
    domain: 'traderepublic.com',
    steps: [
      tr('Na app, abra o seu perfil, no canto superior direito.'),
      tr('Escolha Extratos (“Statements”) → Exportação de transações (“Transactions export”).'),
      tr('Indique o período e toque em Criar.'),
      tr('Guarde o ficheiro.'),
    ],
    note: tr('Se só vir a opção em PDF, atualize a app ou experimente no site.'),
  },
  {
    id: 'etoro',
    label: 'eToro',
    domain: 'etoro.com',
    steps: [
      tr('Entre na eToro no computador e abra Definições (“Settings”) → Conta (“Account”).'),
      tr('Em Extrato de conta (“Account Statement”), clique em Ver (“View”).'),
      tr('Escolha o período, desde a abertura da conta, e clique em Criar (“Create”).'),
      tr('Descarregue no botão XLS, no canto superior direito.'),
    ],
    note: tr('CFD e cripto contam só para os fundos livres, não aparecem como posições.'),
  },
  {
    id: 'saxo',
    label: 'Saxo',
    domain: 'home.saxo',
    steps: [
      tr('Entre no SaxoTraderGO ou no SaxoInvestor e abra Carteira (“Portfolio”) → Conta (“Account”).'),
      tr('Abra as Transações (“Transactions”) e indique o período, desde o primeiro depósito.'),
      tr('Clique em Exportar e escolha Excel.'),
    ],
  },
  {
    id: 'scalable',
    label: 'Scalable Capital',
    domain: 'scalable.capital',
    steps: [
      tr('Entre na Scalable Capital no computador e abra as Transações.'),
      tr('Selecione todas as transações e exporte para CSV.'),
    ],
    note: tr('A exportação pode depender do seu plano na Scalable (PRIME ou PRIME+).'),
  },
  {
    id: 'other',
    label: tr('Outra corretora'),
    domain: '',
    steps: [
      tr('Na sua corretora, procure Histórico, Extratos ou Transações.'),
      tr('Escolha o período completo e exporte em Excel ou CSV.'),
      tr('Carregue o ficheiro aqui: se não o reconhecermos, pedimos-lhe que indique as colunas.'),
    ],
    note: tr('O ficheiro tem de trazer pelo menos a data, o ativo, a quantidade e o preço (ou o total).'),
  },
]
