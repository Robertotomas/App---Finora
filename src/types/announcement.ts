import { tr } from '@/i18n'

export enum AnnouncementTag {
  New = 0,
  Improvement = 1,
  Fix = 2,
}

/** Novidade como a app a mostra (já no idioma de quem lê). */
export interface Announcement {
  id: string
  tag: AnnouncementTag
  title: string
  body: string
  linkUrl: string | null
  imageUrl: string | null
  publishedAt: string
  isNew: boolean
}

export interface SaveAnnouncementRequest {
  tag: AnnouncementTag
  titlePt: string
  bodyPt: string
  titleEn: string | null
  bodyEn: string | null
  linkUrl: string | null
}

export interface AdminAnnouncement extends SaveAnnouncementRequest {
  id: string
  hasImage: boolean
  publishedAt: string | null
  createdAt: string
}

export const ANNOUNCEMENT_TAGS: { value: AnnouncementTag; label: string; tone: string }[] = [
  { value: AnnouncementTag.New, label: tr('Novo##novidade'), tone: 'success' },
  { value: AnnouncementTag.Improvement, label: tr('Melhoria'), tone: 'info' },
  { value: AnnouncementTag.Fix, label: tr('Correção'), tone: 'warning' },
]
