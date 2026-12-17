import type { Asset } from './asset'

/** An asset attached to a content block. `draft` media is not public yet. */
export interface ContentAsset extends Asset {
  draft: boolean
  createdAt: string
  updatedAt: string
}

/**
 * Unpublished edits stored in ContentBlock.draft.
 * Mirrors the editable live columns plus the ordered asset ids that make up
 * the draft's media. `section` and `type` are never part of a draft.
 */
export interface ContentDraft {
  title?: string
  subtitle?: string
  ctaText?: string
  ctaLink?: string
  layoutType?: string
  textPosition?: string
  body?: string
  sortOrder?: number
  active?: boolean
  startsAt?: string
  endsAt?: string
  assetIds?: string[]
}

/**
 * Result of discarding a draft. A block that was never published has no live
 * content to fall back to, so its draft discard deletes the block entirely.
 */
export interface DiscardContentDraftResult {
  message: string
  deleted: boolean
}

/** A homepage section block as returned by the content API. */
export interface ContentBlock {
  id: string
  section: string
  title: string | null
  subtitle: string | null
  badge: string | null
  ctaText: string | null
  ctaLink: string | null
  linkUrl: string | null
  type: string
  layoutType: string | null
  textPosition: string | null
  body: string | null
  sortOrder: number
  active: boolean
  startsAt: string | null
  endsAt: string | null
  draft: ContentDraft | null
  hasDraft: boolean
  publishedAt: string | null
  assets: ContentAsset[]
  createdAt: string
  updatedAt: string
}
