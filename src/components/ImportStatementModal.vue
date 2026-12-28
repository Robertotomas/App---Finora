<script setup lang="ts">
import { LOCALE, tr } from '@/i18n'
import { PT_GROUPING } from '@/utils/numberFormat'
import { ref, computed } from 'vue'
import BaseModal from './BaseModal.vue'
import BaseSelect from './BaseSelect.vue'
import UiButton from './ui/UiButton.vue'
import BrandLogo from './BrandLogo.vue'
import { investmentsApi } from '@/api/investments'
import { useInvestmentsStore } from '@/stores/investments'
import { useToast } from '@/composables/useToast'
import {
  parseStatement, importWithMapping, detectSideMode, saveMapping, loadSavedMapping, mergeImports, shouldSuggestFee, isMappingValid, FIELD_DEFS,
} from '@/utils/brokerImport'
import { EXPORT_GUIDES } from '@/utils/brokerImport/exportGuides'
import type { ColumnMapping, FieldKey, NormalizedImport, TableAdapter, TableData, FxFeeEstimate } from '@/utils/brokerImport'
import type { InvestmentImportResult } from '@/types/investment'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; done: [created: number] }>()

const store = useInvestmentsStore()
const toast = useToast()

type Step = 'pick' | 'mapping' | 'preview'
const step = ref<Step>('pick')

/** Um ficheiro escolhido e o resultado da leitura. */
interface Entry {
  file: File
  status: 'ready' | 'mapping' | 'error'
  message?: string
  data?: NormalizedImport
  table: TableData | null
  mapping: ColumnMapping
  adapter: TableAdapter | null
  label: string
  /** O utilizador pediu para mapear à mão (não reaplicar o mapeamento memorizado). */
  manual?: boolean
  /** Leitura automática anterior ao mapeamento à mão (para poder voltar atrás). */
  detected?: Pick<Entry, 'data' | 'adapter' | 'label'>
}
const entries = ref<Entry[]>([])
const readingName = ref('')
const normalized = ref<NormalizedImport | null>(null)
const previewing = ref(false)
const importing = ref(false)
const preview = ref<InvestmentImportResult | null>(null)
const error = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

// Ficheiro em mapeamento + estado do mapeador (genérico, ou corretora detetada cujas colunas não foram todas reconhecidas)
const mappingEntry = ref<Entry | null>(null)
const table = computed(() => mappingEntry.value?.table ?? null)
const mapping = ref<ColumnMapping>({})
const mappingAdapter = computed(() => mappingEntry.value?.adapter ?? null)
const mappingLabel = computed(() => mappingEntry.value?.label ?? '')

// Taxa de conversão: definição atual do agregado + checkbox "Usar X%" (só aplicada ao importar).
const currentFee = ref<number | null>(null)
const applyFee = ref(false)

// Guia "Como obter o ficheiro?" por corretora.
const guideId = ref('')
const guideOptions = EXPORT_GUIDES.map((g) => ({ value: g.id, label: g.label }))
const guide = computed(() => EXPORT_GUIDES.find((g) => g.id === guideId.value) ?? null)
const guideDomain = (id: string | number) => EXPORT_GUIDES.find((g) => g.id === id)?.domain

const fields = FIELD_DEFS
const headers = computed(() => table.value?.headers ?? [])
const rows = computed(() => table.value?.rows ?? [])

function reset() {
  step.value = 'pick'
  entries.value = []
  normalized.value = null
  preview.value = null
  error.value = null
  previewing.value = false
  importing.value = false
  mappingEntry.value = null
  mapping.value = {}
  applyFee.value = false
}

function handleClose() {
  if (previewing.value || importing.value) return
  reset()
  emit('close')
}

function pickFile() {
  fileInput.value?.click()
}
async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = '' // permite voltar a escolher o mesmo ficheiro
  await loadFiles(files)
}
async function onDrop(e: DragEvent) {
  await loadFiles([...(e.dataTransfer?.files ?? [])])
}

async function readFile(f: File): Promise<Entry> {
  const base = { file: f, table: null, mapping: {}, adapter: null, label: '' }
  if (!/\.(xlsx|xls|csv)$/i.test(f.name)) return { ...base, status: 'error', message: tr('Escolha um ficheiro Excel (.xlsx) ou CSV.') }
  const outcome = await parseStatement(f)
  if (outcome.kind === 'error') return { ...base, status: 'error', message: outcome.message }
  if (outcome.kind === 'mapping') {
    return { ...base, status: 'mapping', table: outcome.table, mapping: outcome.mapping, adapter: outcome.adapter, label: outcome.brokerLabel }
  }
  return { ...base, status: 'ready', table: outcome.table, data: outcome.data, label: outcome.data.brokerLabel }
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified

/** Junta os ficheiros aos que já estavam carregados (só saem com o ✕). */
async function loadFiles(chosen: File[]) {
  if (previewing.value || importing.value) return
  const files = chosen.filter((f) => !entries.value.some((e) => sameFile(e.file, f)))
  if (files.length === 0) return
  error.value = null
  previewing.value = true
  // Em paralelo: a taxa atual do agregado (para comparar com a detetada). Tolerante a falhas.
  const feePromise = store.fetchSettings().then((v) => { currentFee.value = v }).catch(() => {})
  try {
    const read: Entry[] = []
    for (const f of files) {
      readingName.value = f.name
      read.push(await readFile(f))
    }
    entries.value = [...entries.value, ...read]
    await feePromise
    await advance()
  } catch {
    error.value = tr('Não foi possível ler o ficheiro. Tente novamente.')
  } finally {
    previewing.value = false
  }
}

/** Próximo passo: mapear o ficheiro que ainda precisa ou, se já não houver, pré-visualizar tudo junto. */
async function advance() {
  for (const e of entries.value) {
    if (e.status !== 'mapping' || !e.table) continue
    // Mesmas colunas de um ficheiro já mapeado (ex.: um por ano) → não voltar a perguntar.
    const saved = e.manual ? null : loadSavedMapping(e.table.headers)
    const data = saved && isMappingValid(saved) ? importWithMapping(e.table, saved, e.adapter) : null
    if (data?.trades.length) {
      e.data = data
      e.status = 'ready'
      continue
    }
    mappingEntry.value = e
    mapping.value = e.mapping
    preview.value = null
    error.value = null
    step.value = 'mapping'
    return
  }

  const ready = entries.value.filter((e) => e.status === 'ready' && e.data)
  if (ready.length === 0) {
    error.value = entries.value.length === 1
      ? entries.value[0].message ?? null
      : entries.value.length > 1 ? tr('Não foi possível ler nenhum dos ficheiros escolhidos.') : null
    entries.value = []
    step.value = 'pick'
    return
  }
  normalized.value = mergeImports(ready.map((e) => ({ name: e.file.name, data: e.data! })))
  applyFee.value = false
  await runPreview()
}

/** "Não é esta corretora?" → mapeamento manual (genérico, sem os extras do adaptador). */
async function mapManually(e: Entry) {
  const detected = { data: e.data, adapter: e.adapter, label: e.label }
  Object.assign(e, { status: 'mapping', adapter: null, label: '', data: undefined, manual: true, detected })
  await advance()
}

/** Sair do mapeamento: repõe a leitura automática, se havia; senão deixa o ficheiro de fora. */
async function leaveMapping() {
  const e = mappingEntry.value
  if (!e) return
  if (e.detected) {
    Object.assign(e, { ...e.detected, status: 'ready', manual: false, detected: undefined })
    await advance()
  } else {
    await removeEntry(e)
  }
}

async function removeEntry(e: Entry) {
  entries.value = entries.value.filter((x) => x !== e)
  await advance()
}

/* ── Mapeamento ── */
const columnOptions = computed(() => [
  { value: -1, label: '—' },
  ...headers.value.map((h, i) => ({ value: i, label: h || tr('Coluna {0}', [i + 1]) })),
])

function colValue(key: FieldKey): number {
  const v = mapping.value[key]
  return v == null ? -1 : v
}
function setCol(key: FieldKey, value: number) {
  const next = { ...mapping.value }
  if (value < 0) delete next[key]
  else next[key] = value
  mapping.value = next
}
function sampleFor(key: FieldKey): string {
  const idx = mapping.value[key]
  if (idx == null || !rows.value.length) return ''
  const v = rows.value.find((r) => (r[idx] ?? '').trim())?.[idx] ?? ''
  return String(v).slice(0, 28)
}

const sideBySign = computed(() => rows.value.length > 0 && detectSideMode(rows.value, mapping.value).mode === 'sign')
const mappingValid = computed(() => isMappingValid(mapping.value))

async function confirmMapping() {
  const e = mappingEntry.value
  if (!mappingValid.value || !e?.table) return
  const data = importWithMapping(e.table, mapping.value, e.adapter)
  if (data.trades.length === 0) {
    error.value = tr('Não foi possível extrair compras/vendas com este mapeamento. Verifique as colunas.')
    return
  }
  saveMapping(e.table.headers, mapping.value)
  Object.assign(e, { status: 'ready', data, mapping: mapping.value })
  await advance()
}

const hasNewData = computed(
  () =>
    !!preview.value &&
    (preview.value.created > 0 ||
      preview.value.depositsImported > 0 ||
      (preview.value.dividendsImported ?? 0) > 0 ||
      (preview.value.cashMovementsImported ?? 0) > 0),
)

function send(n: NormalizedImport, dryRun: boolean) {
  return investmentsApi.import(n.trades, n.hasUnparsedRows, dryRun, n.deposits, n.dividends, n.fxSamples, n.cashMovements ?? [])
}

async function runPreview() {
  const n = normalized.value
  if (!n) return
  previewing.value = true
  error.value = null
  step.value = 'preview'
  try {
    const { data } = await send(n, true)
    preview.value = data
    if (data.error) error.value = data.error
  } catch {
    error.value = tr('Falha ao processar. Tente novamente.')
    preview.value = null // a anterior já não corresponde aos ficheiros; a lista fica, para tentar de novo
  } finally {
    previewing.value = false
  }
}

async function confirmImport() {
  // Importa se há transações, depósitos ou dividendos novos; aplica a taxa só se a checkbox estiver marcada.
  const n = normalized.value
  const saveFee = applyFee.value && showFeeNotice.value && detectedFee.value
  if (!n || !preview.value || (!hasNewData.value && !saveFee)) return
  importing.value = true
  error.value = null
  try {
    let created = 0
    if (hasNewData.value) created = (await send(n, false)).data.created
    if (saveFee) {
      try {
        currentFee.value = await store.saveSettings(saveFee.percent)
        toast.success(tr('Taxa de conversão definida para {0}', [fmtPct(saveFee.percent)]))
      } catch {
        toast.error(hasNewData.value
          ? tr('Os dados foram importados, mas não foi possível atualizar a taxa de conversão.')
          : tr('Não foi possível atualizar a taxa de conversão. Tente novamente.'))
      }
    }
    emit('done', created)
    reset()
  } catch {
    error.value = tr('Falha ao importar. Tente novamente.')
  } finally {
    importing.value = false
  }
}

/* ── Ficheiros lidos ── */
const single = computed(() => (entries.value.length === 1 ? entries.value[0] : null))
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}
function countsText(d: NormalizedImport): string {
  return [
    plural(d.trades.length, tr('operação'), tr('operações')),
    plural(d.deposits.length, tr('depósito'), tr('depósitos')),
    plural(d.dividends.length, tr('dividendo'), tr('dividendos')),
  ].join(' · ')
}
const brokerDomain = (d?: NormalizedImport) => EXPORT_GUIDES.find((g) => g.id === d?.broker)?.domain || null
const warnings = computed(() => normalized.value?.warnings ?? [])

/* ── Taxa de conversão detetada (explícita no extrato, ou inferida no servidor) ── */
const detectedFee = computed<FxFeeEstimate | null>(() => {
  const explicit = normalized.value?.fxFee
  if (explicit) return explicit
  const inferred = preview.value?.fxFeeEstimate
  return inferred ? { percent: Number(inferred.percent), source: inferred.source, sampleSize: inferred.sampleSize } : null
})
const showFeeNotice = computed(
  () => !!detectedFee.value && currentFee.value != null && shouldSuggestFee(detectedFee.value, currentFee.value),
)
function fmtPct(v: number): string {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) + '%'
}
function fmtPrice(v: number, ccy: string): string {
  try {
    return new Intl.NumberFormat(LOCALE, { ...PT_GROUPING, style: 'currency', currency: ccy || 'EUR' }).format(v)
  } catch {
    return `${v} ${ccy}`
  }
}
function fmtQty(v: number): string {
  return new Intl.NumberFormat(LOCALE, { ...PT_GROUPING, maximumFractionDigits: 6 }).format(v)
}
function fmtDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' })
}
</script>

<template>
  <BaseModal
    v-if="open"
    :title="tr('Importar de corretora')"
    @close="handleClose"
  >
    <div class="imp">
      <input ref="fileInput" type="file" multiple accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="imp-file" @change="onFileChange" />
      <!-- Passo 1: escolher ficheiro -->
      <template v-if="step === 'pick'">
        <p class="imp-intro">
          {{ tr('Carregue o extrato de transações da sua corretora em') }} <strong>Excel (.xlsx)</strong> {{ tr('ou') }} <strong>CSV</strong>{{ tr('. Pode escolher vários ficheiros de uma vez.') }}
        </p>

        <div class="imp-drop" :class="{ busy: previewing }" @click="pickFile" @dragover.prevent @drop.prevent="onDrop">
          <template v-if="previewing">
            <div class="spinner"></div>
            <p>{{ tr('A ler “{0}”…', [readingName]) }}</p>
          </template>
          <template v-else>
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
            <p class="imp-drop-title">{{ tr('Selecionar ficheiros') }}</p>
            <p class="imp-drop-sub">{{ tr('Excel (.xlsx) ou CSV — arraste um ou vários para aqui') }}</p>
          </template>
        </div>

        <p v-if="error" class="imp-error">{{ error }}</p>

        <section class="imp-guide" aria-labelledby="imp-guide-title">
          <h3 id="imp-guide-title" class="imp-guide-title">{{ tr('Como obter o ficheiro?') }}</h3>
          <BaseSelect v-model="guideId" :options="guideOptions" :placeholder="tr('Escolha a sua corretora')">
            <template #icon="{ option }">
              <BrandLogo :domain="guideDomain(option.value) || null" :size="20" />
            </template>
          </BaseSelect>
          <template v-if="guide">
            <ol class="imp-guide-steps">
              <li v-for="s in guide.steps" :key="s">{{ s }}</li>
            </ol>
            <p v-if="guide.note" class="imp-guide-note">{{ guide.note }}</p>
            <p class="imp-note">{{ tr('Os nomes dos menus podem variar com o idioma e a versão da corretora.') }}</p>
          </template>
        </section>
      </template>

      <!-- Passo 2: mapeamento de colunas (genérico) -->
      <template v-else-if="step === 'mapping'">
        <p v-if="entries.length > 1" class="imp-note">{{ tr('Ficheiro:') }} <strong>{{ mappingEntry?.file.name }}</strong></p>
        <p v-if="mappingLabel && mappingAdapter" class="imp-intro">
          {{ tr('Detetámos um extrato da') }} <strong>{{ mappingLabel }}</strong>{{ tr(', mas não reconhecemos todas as colunas. Associe-as aos campos — auto-preenchemos o que reconhecemos.') }}
        </p>
        <p v-else class="imp-intro">{{ tr('Associe as colunas do seu ficheiro aos campos. Auto-preenchemos o que reconhecemos.') }}</p>

        <div class="imp-map">
          <div v-for="f in fields" :key="f.key" class="imp-map-row">
            <label class="imp-map-label">
              {{ f.label }}<span v-if="f.required" class="imp-req">*</span>
            </label>
            <div class="imp-map-control">
              <BaseSelect
                :model-value="colValue(f.key)"
                :options="columnOptions"
                placeholder="—"
                @update:model-value="(v) => setCol(f.key, Number(v))"
              />
              <span v-if="sampleFor(f.key)" class="imp-map-sample">{{ tr('ex.: {0}', [sampleFor(f.key)]) }}</span>
            </div>
          </div>
        </div>

        <p v-if="sideBySign && mapping.side == null" class="imp-note">
          {{ tr('Compra/Venda será deduzida pelo') }} <strong>{{ tr('sinal da quantidade') }}</strong> {{ tr('(negativo = venda).') }}
        </p>
        <p v-if="error" class="imp-error">{{ error }}</p>

      </template>

      <!-- Passo 3: pré-visualização -->
      <template v-else-if="step === 'preview'">
        <ul class="imp-files" :aria-label="tr('Ficheiros escolhidos')">
          <li v-for="(e, i) in entries" :key="i" class="imp-file-row">
            <BrandLogo :domain="brokerDomain(e.data)" :size="24" />
            <div class="imp-row-main">
              <span class="imp-file-name" :title="e.file.name">{{ e.file.name }}</span>
              <span v-if="e.data" class="imp-row-meta">{{ e.data.brokerLabel }} · {{ countsText(e.data) }}</span>
              <button
                v-if="e.data && e.data.broker !== 'generic' && e.table?.headers.length" type="button" class="imp-link imp-file-map"
                :disabled="previewing || importing" @click="mapManually(e)"
              >{{ tr('Não é esta corretora?') }}</button>
              <span v-if="e.status === 'error'" class="imp-file-error">{{ tr('{0} Este ficheiro não será importado.', [e.message]) }}</span>
            </div>
            <button
              type="button" class="imp-file-remove" :disabled="previewing || importing"
              :aria-label="tr('Retirar {0}', [e.file.name])" :title="tr('Retirar')" @click="removeEntry(e)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </li>
        </ul>
        <button
          type="button" class="imp-add" :disabled="previewing || importing"
          @click="pickFile" @dragover.prevent @drop.prevent="onDrop"
        >
          <span v-if="previewing" class="spinner spinner--sm" aria-hidden="true"></span>
          <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          {{ previewing ? tr('A ler…') : tr('Adicionar mais ficheiros') }}
        </button>

        <template v-if="preview">
        <div class="imp-summary">
          <div class="imp-stat">
            <span class="imp-stat-num">{{ preview.detected }}</span>
            <span class="imp-stat-label">{{ tr('detetadas') }}</span>
          </div>
          <div class="imp-stat imp-stat--new">
            <span class="imp-stat-num">{{ preview.created }}</span>
            <span class="imp-stat-label">{{ tr('novas') }}</span>
          </div>
          <div class="imp-stat imp-stat--dup">
            <span class="imp-stat-num">{{ preview.skipped }}</span>
            <span class="imp-stat-label">{{ tr('duplicadas') }}</span>
          </div>
        </div>

        <p v-if="preview.skipped > 0" class="imp-note">
          {{ tr('{0} {1}: já {2} na sua conta{3}.', [preview.skipped, preview.skipped === 1 ? tr('transação repetida foi ignorada') : tr('transações repetidas foram ignoradas'), preview.skipped === 1 ? tr('existia') : tr('existiam'), single ? '' : tr(' ou em mais do que um dos ficheiros')]) }}
        </p>
        <p v-if="preview.hasUnparsedRows" class="modal-note modal-note--warning">
          {{ tr('Algumas linhas não foram reconhecidas. Confirme os valores antes de importar.') }}
        </p>
        <p v-for="(w, i) in warnings" :key="'w' + i" class="imp-note">{{ w }}</p>

        <p v-if="detectedFee && currentFee != null && !showFeeNotice" class="imp-note">
          {{ tr('A sua taxa de conversão atual ({0}) está de acordo com o extrato.', [fmtPct(currentFee)]) }}
        </p>
        <div v-else-if="detectedFee && currentFee != null" class="imp-fee">
          <p class="imp-fee-title">
            {{ tr('Taxa de conversão {0}:', [detectedFee.source === 'explicit' ? tr('indicada no extrato') : tr('estimada')]) }}
            <strong>{{ fmtPct(detectedFee.percent) }}</strong>
          </p>
          <p class="imp-fee-text">
            <template v-if="detectedFee.source === 'explicit'">
              {{ tr('Valor cobrado pela corretora nas conversões de moeda, lido diretamente do ficheiro.') }}
            </template>
            <template v-else>
              {{ tr('É uma estimativa: comparámos o câmbio aplicado em {0} {1} com o câmbio de referência do BCE. Pode diferir ligeiramente da taxa oficial da corretora — confirme no site da corretora.', [detectedFee.sampleSize, detectedFee.sampleSize === 1 ? tr('operação') : tr('operações')]) }}
            </template>
          </p>
          <label class="checkbox-row imp-fee-check">
            <input v-model="applyFee" type="checkbox" />
            {{ tr('Usar {0} como taxa de conversão', [fmtPct(detectedFee.percent)]) }}
          </label>
          <p class="imp-fee-text">
            {{ tr('Se não marcar, mantém-se a taxa atual de') }} <strong>{{ fmtPct(currentFee) }}</strong>{{ tr('{0}. Pode alterá-la a qualquer momento em Investimentos, no menu "⋯" → "Taxa de conversão da corretora".', [currentFee === 0 ? tr(' (sem taxa)') : '']) }}
          </p>
        </div>
        <p v-if="preview.depositsImported > 0" class="imp-note">
          {{ tr('+ {0} {1} para a métrica de depósitos.', [preview.depositsImported, preview.depositsImported === 1 ? tr('depósito') : tr('depósitos')]) }}
        </p>
        <p v-if="(preview.dividendsImported ?? 0) > 0" class="imp-note">
          + {{ preview.dividendsImported }} {{ preview.dividendsImported === 1 ? tr('dividendo') : tr('dividendos') }}.
        </p>
        <p v-if="(preview.cashMovementsImported ?? 0) > 0" class="imp-note">
          {{ tr('+ {0} {1} de caixa (juros, taxas) para os fundos livres.', [preview.cashMovementsImported, preview.cashMovementsImported === 1 ? tr('outro movimento') : tr('outros movimentos')]) }}
        </p>
        <p v-if="!hasNewData" class="imp-note">{{ tr('Não há dados novos para importar.') }}</p>

        <div class="imp-list">
          <div v-for="(it, i) in preview.items" :key="i" class="imp-row" :class="{ dup: it.status === 'duplicate' }">
            <span class="imp-row-op" :class="it.operation === 'Compra' ? 'buy' : 'sell'">{{ it.operation === 'Compra' ? 'C' : 'V' }}</span>
            <div class="imp-row-main">
              <span class="imp-row-sym">{{ it.providerSymbol }}</span>
              <span class="imp-row-meta">{{ fmtDate(it.date) }} · {{ fmtQty(it.quantity) }} × {{ fmtPrice(it.unitPrice, it.currency) }}</span>
            </div>
            <span v-if="it.status === 'duplicate'" class="imp-row-badge">{{ tr('já existe') }}</span>
          </div>
        </div>

        </template>

        <p v-if="error" class="imp-error">{{ error }}</p>

      </template>
    </div>

    <template #footer>
      <template v-if="step === 'pick'">
        <UiButton variant="secondary" :disabled="previewing" @click="handleClose">{{ tr('Fechar') }}</UiButton>
      </template>
      <template v-else-if="step === 'mapping'">
        <UiButton v-if="entries.length === 1 || mappingEntry?.detected" variant="secondary" :disabled="previewing" @click="leaveMapping">{{ tr('Voltar') }}</UiButton>
        <UiButton v-else variant="secondary" :disabled="previewing" @click="leaveMapping">{{ tr('Ignorar ficheiro') }}</UiButton>
        <UiButton :loading="previewing" :disabled="!mappingValid" @click="confirmMapping">{{ tr('Continuar') }}</UiButton>
      </template>
      <template v-else-if="step === 'preview'">
        <UiButton variant="secondary" :disabled="importing || previewing" @click="handleClose">{{ tr('Cancelar') }}</UiButton>
        <UiButton v-if="!preview" :loading="previewing" @click="runPreview">{{ tr('Tentar de novo') }}</UiButton>
        <UiButton v-else :loading="importing" :disabled="previewing || (!hasNewData && !(applyFee && showFeeNotice))" @click="confirmImport">
          <template v-if="!hasNewData">{{ tr('Guardar taxa') }}</template>
          <template v-else-if="preview.created > 0">{{ tr('Importar {0} {1}', [preview.created, preview.created === 1 ? tr('nova') : tr('novas')]) }}</template>
          <template v-else>{{ tr('Importar') }}</template>
        </UiButton>
      </template>
    </template>
  </BaseModal>
</template>

<style scoped>
.imp {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.imp-intro {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-text-secondary);
}
.imp-intro strong {
  color: var(--color-text-strong);
}

/* Zona de largar ficheiro */
.imp-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: var(--space-8) var(--space-4);
  border: 1.5px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
  text-align: center;
  transition: border-color var(--transition-fast), background var(--transition-fast), color var(--transition-fast);
}
.imp-drop:hover {
  border-color: var(--color-border-strong);
  background: var(--color-selected);
  color: var(--color-selected-text);
}
.imp-drop.busy {
  cursor: default;
}
.imp-drop p {
  margin: 0;
  font-size: var(--text-sm);
}
.imp-file {
  display: none;
}
.imp-drop .imp-drop-title {
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.imp-drop .imp-drop-sub {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

/* Guia de exportação */
.imp-guide {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.imp-guide-title {
  margin: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.imp-guide-steps {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding-left: var(--space-5);
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-text);
}
.imp-guide-steps li::marker {
  font-weight: var(--weight-semibold);
  color: var(--color-text-muted);
}
.imp-guide-note {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-text-secondary);
}

/* Mapeamento */
.imp-map {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.imp-map-row {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  align-items: center;
  gap: var(--space-3);
}
@media (max-width: 520px) {
  .imp-map-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
}
.imp-map-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.imp-req {
  margin-left: 2px;
  color: var(--color-danger);
}
.imp-map-control {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.imp-map-sample {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Pré-visualização */
.imp-link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-primary-text);
  cursor: pointer;
}
.imp-link:hover {
  text-decoration: underline;
}
.imp-files {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.imp-file-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
}
.imp-file-row + .imp-file-row {
  border-top: 1px solid var(--color-border-subtle);
}
.imp-file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.imp-file-map {
  align-self: flex-start;
}
.imp-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 40px;
  padding: var(--space-2) var(--space-4);
  border: 1.5px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text-secondary);
  cursor: pointer;
}
.imp-add:hover:not(:disabled) {
  background: var(--color-selected);
  color: var(--color-selected-text);
}
.imp-add:disabled {
  cursor: default;
}
.imp-file-error {
  font-size: var(--text-xs);
  color: var(--color-danger);
}
.imp-file-remove {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
}
.imp-file-remove:hover:not(:disabled) {
  background: var(--color-surface-hover);
  color: var(--color-text-strong);
}

.imp-fee {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}
.imp-fee-text {
  flex: 1;
  margin: 0;
  font-size: var(--text-xs);
  line-height: 1.45;
  color: var(--color-text-secondary);
}
.imp-fee-text strong {
  color: var(--color-text-strong);
}
.imp-fee-title {
  margin: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text);
}
.imp-fee-title strong {
  color: var(--color-text-strong);
}
.imp-fee-check {
  margin: var(--space-1) 0;
}
.imp-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
}
.imp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}
.imp-stat-num {
  font-size: var(--text-xl);
  font-weight: var(--weight-bold);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
}
.imp-stat-label {
  font-size: var(--text-2xs);
  font-weight: var(--weight-semibold);
  text-transform: uppercase;
  letter-spacing: var(--tracking-caps);
  color: var(--color-text-muted);
}
.imp-stat--new .imp-stat-num {
  color: var(--color-primary-text);
}
.imp-stat--dup .imp-stat-num {
  color: var(--color-text-muted);
}

.imp-note {
  margin: 0;
  font-size: var(--text-xs);
  line-height: 1.45;
  color: var(--color-text-muted);
}

.imp-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 260px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.imp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px var(--space-2);
  border-radius: var(--radius-sm);
}
.imp-row:hover {
  background: var(--color-surface-hover);
}
.imp-row.dup {
  opacity: 0.55;
}
.imp-row-op {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 6px;
  font-size: var(--text-2xs);
  font-weight: var(--weight-bold);
}
.imp-row-op.buy {
  color: var(--color-success);
  background: var(--color-success-soft);
}
.imp-row-op.sell {
  color: var(--color-danger);
  background: var(--color-danger-soft);
}
.imp-row-main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}
.imp-row-sym {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}
.imp-row-meta {
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
.imp-row-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: var(--text-2xs);
  font-weight: var(--weight-semibold);
  color: var(--color-text-secondary);
  background: var(--color-surface-muted);
}

.imp-error {
  margin: 0;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-danger);
}

.spinner {
  width: 28px;
  height: 28px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-primary-text);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.spinner--sm {
  width: 16px;
  height: 16px;
  border-width: 2px;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
