<script setup lang="ts">
import { tr } from '@/i18n'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ANNOUNCEMENT_TAGS, type AnnouncementTag } from '@/types/announcement'
import { formatDay } from '@/types/feedback'

/** Uma novidade: no painel do header e na pré-visualização do /admin. O texto nunca é interpretado como HTML. */
const props = defineProps<{
  tag: AnnouncementTag
  title: string
  body: string
  date: string
  linkUrl?: string | null
  imageSrc?: string | null
  isNew?: boolean
}>()
const emit = defineEmits<{ navigate: [] }>()

const meta = computed(() => ANNOUNCEMENT_TAGS.find((t) => t.value === props.tag) ?? ANNOUNCEMENT_TAGS[0])
/** O servidor já valida; aqui só se confirma que nada além de https ou de uma página da app vira link. */
const internal = computed(() => /^\/(?![/\\])/.test(props.linkUrl ?? ''))
const external = computed(() => /^https:\/\//i.test(props.linkUrl ?? ''))
</script>

<template>
  <article class="news">
    <div class="news-meta">
      <span class="ui-badge" :class="`ui-badge--${meta.tone}`">{{ meta.label }}</span>
      <span>{{ formatDay(date) }}</span>
      <span v-if="isNew" class="news-dot" role="img" :aria-label="tr('Por ler')" />
    </div>
    <h3 class="news-title">{{ title }}</h3>
    <img v-if="imageSrc" :src="imageSrc" alt="" class="news-img" loading="lazy" />
    <p class="news-body">{{ body }}</p>
    <RouterLink v-if="internal" :to="linkUrl!" class="news-link" @click="emit('navigate')">{{ tr('Ver na app') }}</RouterLink>
    <a v-else-if="external" :href="linkUrl!" target="_blank" rel="noopener noreferrer" class="news-link">{{ tr('Saber mais') }}</a>
  </article>
</template>

<style scoped>
.news {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}
.news-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}
.news-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-primary-text);
}
.news-title {
  margin: 0;
  font-size: var(--text-base);
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
  overflow-wrap: anywhere;
}
.news-img {
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
.news-body {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.55;
  color: var(--color-text-secondary);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.news-link {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--color-primary-text);
  text-decoration: none;
}
.news-link:hover {
  text-decoration: underline;
}
</style>
