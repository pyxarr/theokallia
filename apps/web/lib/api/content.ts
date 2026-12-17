import type { ContentBlock } from '@theokallia/types'

const API_URL =
  process.env.API_URL ??
  (process.env.NODE_ENV === 'development' ? 'http://localhost:3333' : '')

if (!API_URL && process.env.NODE_ENV === 'production') {
  throw new Error('API_URL is required in production')
}

export interface ContentResult {
  blocks: ContentBlock[]
  /** True only when the signed preview token was accepted. */
  preview: boolean
  /** True when a preview token was supplied but the preview request failed. */
  previewFailed: boolean
}

interface ContentOptions {
  /** Restrict the result to one placement, e.g. "hero" or "banner". */
  type?: string
  /** Signed, short-lived preview pass minted by the admin dashboard. */
  previewToken?: string
}

const isVisible = (block: ContentBlock) => {
  if (!block.active) return false
  const now = Date.now()
  if (block.startsAt && new Date(block.startsAt).getTime() > now) return false
  if (block.endsAt && new Date(block.endsAt).getTime() < now) return false
  return true
}

/** A never-published block exists only because a draft created it. */
const isDraftOnly = (block: ContentBlock) =>
  block.hasDraft && !block.publishedAt

const selectBlocks = (
  blocks: ContentBlock[],
  type?: string,
  includeDraftOnly = false,
) =>
  blocks
    .filter((block) =>
      includeDraftOnly && isDraftOnly(block) ? true : isVisible(block),
    )
    .filter((block) => (type ? block.type === type : true))

async function requestBlocks(path: string): Promise<ContentBlock[] | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      // Preview and live content are both per-request; never cache either.
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!res.ok) return null
    return (await res.json()) as ContentBlock[]
  } catch {
    return null
  }
}

async function requestLive(type?: string) {
  const livePath = type
    ? `/v1/content?type=${encodeURIComponent(type)}`
    : '/v1/content'
  const blocks = await requestBlocks(livePath)
  return selectBlocks(blocks ?? [], type)
}

/**
 * Server-side homepage content.
 *
 * With `previewToken`, the public preview endpoint is called with the signed
 * pass minted by the admin dashboard — no cookies are forwarded. Draft-only
 * blocks skip the visibility filter so brand-new content is visible too.
 * When the token is rejected (or the API is down) the live payload is used
 * and `previewFailed` lets the page show a notice instead of a preview bar.
 */
export async function getContentBlocks({
  type,
  previewToken,
}: ContentOptions = {}): Promise<ContentResult> {
  if (previewToken) {
    const previewBlocks = await requestBlocks(
      `/v1/content/preview-data?token=${encodeURIComponent(previewToken)}`,
    )

    if (previewBlocks) {
      return {
        blocks: selectBlocks(previewBlocks, type, true),
        preview: true,
        previewFailed: false,
      }
    }

    return {
      blocks: await requestLive(type),
      preview: false,
      previewFailed: true,
    }
  }

  return {
    blocks: await requestLive(type),
    preview: false,
    previewFailed: false,
  }
}
