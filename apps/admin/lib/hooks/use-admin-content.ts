import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ContentAsset,
  ContentBlock,
  DiscardContentDraftResult,
} from '@theokallia/types'
import api from '@/lib/api'

export type {
  ContentAsset,
  ContentBlock,
  ContentDraft,
  DiscardContentDraftResult,
} from '@theokallia/types'

export interface CreateContentBlockData {
  section: string
  title?: string
  subtitle?: string
  ctaText?: string
  ctaLink?: string
  type: 'hero' | 'banner' | 'promotion' | 'about'
  layoutType?: string
  textPosition?: string
  body?: string
  sortOrder?: number
  active?: boolean
  startsAt?: string
  endsAt?: string
}

export type UpdateContentBlockData = Partial<CreateContentBlockData>

/** Draft fields the API accepts (section/type stay fixed on the live block). */
export type SaveContentDraftData = Partial<Omit<CreateContentBlockData, 'section' | 'type'>> & {
  assetIds?: string[]
}

// Upload hooks already live in use-admin-products.ts — re-exported here so
// content editors can import everything they need from one module.
export { useSignUpload, useConfirmUpload, useDeleteUpload } from './use-admin-products'

/**
 * Confirms an upload against a content block. Unlike the generic product
 * confirm hook this carries the `draft` flag so new media stays out of the
 * public listing until the draft is published.
 */
const confirmContentUpload = async (input: {
  publicId: string
  entityId: string
  entityType: 'ContentBlock'
  altText?: string
  resourceType?: 'image' | 'video'
  draft?: boolean
}): Promise<ContentAsset> => {
  const res = await api.post('/uploads/confirm', input)
  return res.data
}

export const useConfirmContentUpload = () => {
  return useMutation({ mutationFn: confirmContentUpload })
}

/**
 * Storefront base URL used by the in-dashboard preview iframe.
 * The editor asks the API for a signed token, then loads
 * `${STOREFRONT_URL}${path}?preview=<token>`.
 */
export const STOREFRONT_URL =
  process.env.NEXT_PUBLIC_STOREFRONT_URL ?? 'http://localhost:3000'

/** Short-lived, read-only pass the storefront accepts as `?preview=`. */
export interface PreviewToken {
  token: string
  expiresAt: string
}

/**
 * Merges a block's draft over its live values so editors can show pending
 * edits. Draft asset order wins when the draft saved one.
 */
export function resolveContentDraft(block: ContentBlock): ContentBlock {
  if (!block.hasDraft || !block.draft) return block

  const { assetIds, ...fields } = block.draft
  const assets = assetIds
    ? assetIds
        .map((id) => block.assets.find((asset) => asset.id === id))
        .filter((asset): asset is ContentAsset => Boolean(asset))
    : block.assets

  return { ...block, ...fields, assets }
}

// Fetchers

const fetchContentBlocks = async (): Promise<ContentBlock[]> => {
  const res = await api.get('/content/all')
  return res.data
}

const fetchContentBlock = async (id: string): Promise<ContentBlock> => {
  const res = await api.get(`/content/${id}`)
  return res.data
}

const createContentBlock = async (
  input: CreateContentBlockData,
): Promise<ContentBlock> => {
  const res = await api.post('/content', input)
  return res.data
}

const updateContentBlock = async ({
  id,
  ...input
}: { id: string } & UpdateContentBlockData): Promise<ContentBlock> => {
  const res = await api.patch(`/content/${id}`, input)
  return res.data
}

const saveContentDraft = async ({
  id,
  ...input
}: { id: string } & SaveContentDraftData): Promise<ContentBlock> => {
  const res = await api.patch(`/content/${id}/draft`, input)
  return res.data
}

const publishContentBlock = async ({ id }: { id: string }): Promise<ContentBlock> => {
  const res = await api.post(`/content/${id}/publish`)
  return res.data
}

const discardContentDraft = async ({
  id,
}: {
  id: string
}): Promise<DiscardContentDraftResult> => {
  const res = await api.delete(`/content/${id}/draft`)
  return res.data
}

const deleteContentBlock = async ({ id }: { id: string }): Promise<void> => {
  await api.delete(`/content/${id}`)
}

const createContentPreviewToken = async (): Promise<PreviewToken> => {
  const res = await api.post('/content/preview-token')
  return res.data
}

// Hooks

/** Every content block (active and inactive) with its assets attached. */
export const useContentBlocks = () => {
  return useQuery({
    queryKey: ['content-blocks'],
    queryFn: fetchContentBlocks,
    staleTime: 1000 * 30,
  })
}

/** Single content block for a section editor. */
export const useContentBlock = (id: string) => {
  return useQuery({
    queryKey: ['content-block', id],
    queryFn: () => fetchContentBlock(id),
    enabled: !!id,
    staleTime: 1000 * 30,
  })
}

export const useCreateContentBlock = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createContentBlock,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
    },
  })
}

export const useUpdateContentBlock = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateContentBlock,
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      void queryClient.invalidateQueries({
        queryKey: ['content-block', variables.id],
      })
    },
  })
}

export const useSaveDraft = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveContentDraft,
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      void queryClient.invalidateQueries({
        queryKey: ['content-block', variables.id],
      })
    },
  })
}

export const usePublishContentBlock = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: publishContentBlock,
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      void queryClient.invalidateQueries({
        queryKey: ['content-block', variables.id],
      })
    },
  })
}

export const useDiscardDraft = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: discardContentDraft,
    onSuccess: (data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      if (data.deleted) {
        queryClient.removeQueries({ queryKey: ['content-block', variables.id] })
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['content-block', variables.id],
        })
      }
    },
  })
}

export const useDeleteContentBlock = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteContentBlock,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
    },
  })
}

/** Mints a 15-minute, read-only pass for the storefront preview iframe. */
export const usePreviewToken = () => {
  return useMutation({ mutationFn: createContentPreviewToken })
}
