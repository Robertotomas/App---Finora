<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import BaseModal from '@/components/BaseModal.vue'
import BaseSelect from '@/components/BaseSelect.vue'
import ImagePicker from '@/components/ImagePicker.vue'
import AnnouncementCard from '@/components/AnnouncementCard.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import UiButton from '@/components/ui/UiButton.vue'
import { adminApi, apiErrorMessage } from '@/api/admin'
import { ANNOUNCEMENT_TAGS, AnnouncementTag, type AdminAnnouncement } from '@/types/announcement'

const props = defineProps<{ item: AdminAnnouncement | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

/** Preenchido depois do 1.º "Guardar": se só a imagem falhar, repetir não cria uma segunda novidade. */
const savedId = ref(props.item?.id ?? null)
const view = ref<'edit' | 'preview'>('edit')
const tag = ref<AnnouncementTag>(props.item?.tag ?? AnnouncementTag.New)
const titlePt = ref(props.item?.titlePt ?? '')
const bodyPt = ref(props.item?.bodyPt ?? '')
const titleEn = ref(props.item?.titleEn ?? '')
const bodyEn = ref(props.item?.bodyEn ?? '')
const linkUrl = ref(props.item?.linkUrl ?? '')
const image = ref<Blob | null>(null)
let originalImage: Blob | null = null
const imageReady = ref(!props.item?.hasImage)
const saving = ref(false)
const error = ref('')

onMounted(async () => {
  if (!props.item?.hasImage) return
  try {
    originalImage = await adminApi.getAnnouncementImage(props.item.id)
    image.value = originalImage
    imageReady.value = true
  } catch {
    error.value = tr('Não foi possível carregar a imagem.')
  }
})

const imageUrl = ref('')
watch(image, (blob) => {
  URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = blob ? URL.createObjectURL(blob) : ''
})
onBeforeUnmount(() => URL.revokeObjectURL(imageUrl.value))

const valid = computed(() => titlePt.value.trim() && bodyPt.value.trim())
const previewDate = props.item?.publishedAt ?? new Date().toISOString()

async function save() {
  if (!valid.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const saved = await adminApi.saveAnnouncement(savedId.value, {
      tag: tag.value,
      titlePt: titlePt.value,
      bodyPt: bodyPt.value,
      titleEn: titleEn.value || null,
      bodyEn: bodyEn.value || null,
      linkUrl: linkUrl.value || null,
    })
    savedId.value = saved.id
    // Se a imagem atual não chegou a carregar, não se mexe nela.
    if (imageReady.value && image.value !== originalImage) {
      await adminApi.setAnnouncementImage(saved.id, image.value)
      originalImage = image.value
    }
    emit('saved')
  } catch (e) {
    error.value = apiErrorMessage(e, tr('Não foi possível guardar. Tente novamente.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal size="lg" :title="item ? tr('Editar novidade') : tr('Nova novidade')" :close-on-backdrop="false" @close="emit('close')">
    <form id="announcement-form" class="modal-form" @submit.prevent="save">
      <SegmentedControl
        v-model="view"
        :options="[{ value: 'edit', label: tr('Editar') }, { value: 'preview', label: tr('Pré-visualizar') }]"
        :aria-label="tr('Vista')"
      />

      <template v-if="view === 'edit'">
        <div class="form-group">
          <label>{{ tr('Etiqueta') }}</label>
          <BaseSelect v-model="tag" :options="ANNOUNCEMENT_TAGS" />
        </div>
        <div class="form-group">
          <label for="an-title-pt">{{ tr('Título em português') }}</label>
          <input id="an-title-pt" v-model="titlePt" class="input" maxlength="120" required />
        </div>
        <div class="form-group">
          <label for="an-body-pt">{{ tr('Texto em português') }}</label>
          <textarea id="an-body-pt" v-model="bodyPt" class="input" rows="4" maxlength="4000" required />
        </div>
        <div class="form-group">
          <label for="an-title-en">{{ tr('Título em inglês') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
          <input id="an-title-en" v-model="titleEn" class="input" maxlength="120" />
        </div>
        <div class="form-group">
          <label for="an-body-en">{{ tr('Texto em inglês') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
          <textarea id="an-body-en" v-model="bodyEn" class="input" rows="4" maxlength="4000" />
          <span class="hint">{{ tr('Sem inglês, quem usa a app em inglês vê o texto em português.') }}</span>
        </div>
        <div class="form-group">
          <label for="an-link">{{ tr('Link') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></label>
          <input id="an-link" v-model="linkUrl" class="input" maxlength="500" placeholder="/goals" />
          <span class="hint">{{ tr('Uma página da app, como /goals, ou um endereço https://') }}</span>
        </div>
        <div class="form-group">
          <span class="form-label">{{ tr('Imagem') }} <span class="form-label-optional">{{ tr('(opcional)') }}</span></span>
          <ImagePicker v-if="imageReady" v-model="image" :label="tr('Escolher imagem')" />
        </div>
      </template>

      <template v-else>
        <div class="preview">
          <AnnouncementCard :tag="tag" :title="titlePt" :body="bodyPt" :date="previewDate" :link-url="linkUrl" :image-src="imageUrl" />
        </div>
        <div v-if="titleEn || bodyEn" class="preview">
          <AnnouncementCard :tag="tag" :title="titleEn || titlePt" :body="bodyEn || bodyPt" :date="previewDate" :link-url="linkUrl" :image-src="imageUrl" />
        </div>
      </template>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    </form>

    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="emit('close')">{{ tr('Cancelar') }}</UiButton>
      <UiButton type="submit" form="announcement-form" :disabled="!valid" :loading="saving">{{ item?.publishedAt ? tr('Guardar') : tr('Guardar rascunho') }}</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.preview {
  max-width: 380px;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
</style>
