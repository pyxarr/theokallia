'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import PreviewSheet from '@/components/content/preview-sheet'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  resolveContentDraft,
  useConfirmContentUpload,
  useContentBlocks,
  useCreateContentBlock,
  useDeleteContentBlock,
  useDeleteUpload,
  useDiscardDraft,
  usePublishContentBlock,
  useSaveDraft,
  useSignUpload,
  type ContentAsset,
  type ContentBlock,
} from '@/lib/hooks/use-admin-content'
import { cn, errorMessage } from '@/lib/utils'

type PromotionLayout = 'three-grid' | 'single-wide' | 'carousel'

interface PromotionForm {
  title: string
  subtitle: string
  ctaText: string
  ctaLink: string
  layoutType: PromotionLayout
  active: boolean
  startsAt: string
  endsAt: string
  sortOrder: number
}

/** A picked file held locally until the draft is saved. */
interface StagedUpload {
  file: File
  previewUrl: string
  fileName: string
  resourceType: 'image'
}

const LAYOUT_ITEMS: Array<{ value: PromotionLayout; label: string }> = [
  { value: 'three-grid', label: 'Three Grid' },
  { value: 'single-wide', label: 'Single Wide' },
  { value: 'carousel', label: 'Carousel' },
]

const LAYOUT_LABELS: Record<PromotionLayout, string> = {
  'three-grid': 'Three Grid',
  'single-wide': 'Single Wide',
  carousel: 'Carousel',
}

const EMPTY_FORM: PromotionForm = {
  title: '',
  subtitle: '',
  ctaText: '',
  ctaLink: '',
  layoutType: 'three-grid',
  active: true,
  startsAt: '',
  endsAt: '',
  sortOrder: 0,
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const MAX_CAROUSEL_IMAGES = 6

function toDateInput(value?: string | null) {
  return value ? value.slice(0, 10) : ''
}

function formatDate(value?: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function sortImages(assets: ContentAsset[]) {
  return [...assets].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
  )
}

function MediaTile({
  src,
  alt,
  unoptimized,
  onRemove,
}: {
  src: string
  alt: string
  unoptimized?: boolean
  onRemove: () => void
}) {
  return (
    <div className="relative aspect-square overflow-hidden bg-muted">
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized={unoptimized}
        sizes="(max-width: 768px) 33vw, 20vw"
        className="object-cover"
      />
      <button
        type="button"
        aria-label={`Remove ${alt}`}
        onClick={onRemove}
        className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
      >
        ×
      </button>
    </div>
  )
}

function AddTile({
  label,
  onClick,
  disabled,
}: {
  label: string
  onClick: () => void
  disabled: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex aspect-square flex-col items-center justify-center gap-2 border border-dashed border-gray-300 bg-muted transition-colors hover:border-black disabled:opacity-50"
    >
      <Upload className="size-5" />
      <span className="px-2 text-center text-xs text-muted-foreground">
        {label}
      </span>
    </button>
  )
}

/** Promotion section editor — lists and manages multiple `type = 'promotion'` blocks. */
export default function PromotionsPage() {
  const queryClient = useQueryClient()
  const { data: blocks, isLoading } = useContentBlocks()
  const { mutateAsync: createBlock, isPending: isCreating } =
    useCreateContentBlock()
  const { mutateAsync: saveDraft, isPending: isSavingDraft } = useSaveDraft()
  const { mutateAsync: publishBlock, isPending: isPublishing } =
    usePublishContentBlock()
  const { mutateAsync: discardDraft, isPending: isDiscarding } =
    useDiscardDraft()
  const { mutateAsync: deleteBlock, isPending: isDeleting } =
    useDeleteContentBlock()
  const { mutateAsync: signUpload } = useSignUpload()
  const { mutateAsync: confirmUpload } = useConfirmContentUpload()
  const { mutateAsync: deleteUpload } = useDeleteUpload()

  const promotions = useMemo(
    () =>
      (blocks ?? [])
        .filter((block) => block.type === 'promotion')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [blocks],
  )

  const [editing, setEditing] = useState<ContentBlock | null | undefined>(
    undefined,
  ) // undefined = closed, null = create, block = edit
  const [form, setForm] = useState<PromotionForm>(EMPTY_FORM)
  const [staged, setStaged] = useState<StagedUpload[]>([])
  const [mediaIds, setMediaIds] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [layoutConfirm, setLayoutConfirm] = useState<{
    next: PromotionLayout
    removed: number
  } | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [deleting, setDeleting] = useState<ContentBlock | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const stagedRef = useRef<StagedUpload[]>([])

  useEffect(() => {
    stagedRef.current = staged
  }, [staged])

  // Object URLs are only needed while a staged file is on screen.
  useEffect(() => {
    return () => {
      stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  const clearStaged = () => {
    stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setStaged([])
  }

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    clearStaged()
    setMediaIds([])
  }

  const openEdit = (block: ContentBlock) => {
    const resolved = resolveContentDraft(block)
    setEditing(block)
    setForm({
      title: resolved.title ?? '',
      subtitle: resolved.subtitle ?? '',
      ctaText: resolved.ctaText ?? '',
      ctaLink: resolved.ctaLink ?? '',
      layoutType: (resolved.layoutType as PromotionLayout) || 'three-grid',
      active: resolved.active,
      startsAt: toDateInput(resolved.startsAt),
      endsAt: toDateInput(resolved.endsAt),
      sortOrder: resolved.sortOrder ?? 0,
    })
    clearStaged()
    setMediaIds(resolved.assets.map((asset) => asset.id))
  }

  const closeEditor = () => {
    if (isCreating || isSavingDraft || isPublishing || isDiscarding || uploading)
      return
    setEditing(undefined)
    clearStaged()
  }

  const updateForm = <K extends keyof PromotionForm,>(
    key: K,
    value: PromotionForm[K],
  ) => setForm((current) => ({ ...current, [key]: value }))

  const activeBlock = editing && editing !== null ? editing : null
  const assetsById = new Map(
    (activeBlock?.assets ?? []).map((asset) => [asset.id, asset]),
  )
  const existingImages = sortImages(
    mediaIds
      .map((id) => assetsById.get(id))
      .filter((asset): asset is ContentAsset => Boolean(asset)),
  )
  const allImages: Array<ContentAsset | StagedUpload> = [
    ...existingImages,
    ...staged,
  ]
  const slotCount =
    form.layoutType === 'three-grid'
      ? 3
      : form.layoutType === 'single-wide'
        ? 1
        : MAX_CAROUSEL_IMAGES
  const visibleImages = allImages.slice(0, slotCount)
  const showPlaceholders = form.layoutType !== 'carousel'
  const placeholderCount = showPlaceholders
    ? Math.max(0, slotCount - visibleImages.length)
    : 0
  const canAddImage = allImages.length < slotCount

  const handleFiles = (files: File[]) => {
    const remainingSlots = Math.max(0, slotCount - existingImages.length - staged.length)
    const accepted = files.filter(
      (file) => IMAGE_TYPES.includes(file.type) && file.size <= MAX_IMAGE_SIZE,
    )
    if (accepted.length !== files.length) {
      toast.error('Unsupported image. Use JPEG, PNG or WebP under 10MB.')
    }
    const valid = accepted.slice(0, remainingSlots)
    if (accepted.length > remainingSlots) {
      toast.error(`Only ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'} allowed.`)
    }
    if (valid.length === 0) return

    // Hold the raw files locally. Nothing is uploaded until a save runs, so
    // cancelling never leaves stray Cloudinary files behind.
    setStaged((current) => [
      ...current,
      ...valid.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
        fileName: file.name,
        resourceType: 'image' as const,
      })),
    ])
  }

  const handleRemoveStaged = (previewUrl: string) => {
    setStaged((current) =>
      current.filter((item) => item.previewUrl !== previewUrl),
    )
    URL.revokeObjectURL(previewUrl)
  }

  const handleRemoveAsset = async (asset: ContentAsset) => {
    // Draft-only media is safe to delete now. Live media is only unlinked from
    // the draft; publishing deletes it, discarding keeps it.
    if (!asset.draft) {
      setMediaIds((current) => current.filter((id) => id !== asset.id))
      toast.success('Removed from draft — publish to remove it live')
      return
    }

    try {
      await deleteUpload(asset.id)
      setMediaIds((current) => current.filter((id) => id !== asset.id))
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('Image removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove image')
    }
  }

  const formPayload = () => ({
    title: form.title.trim() || undefined,
    subtitle: form.subtitle.trim() || undefined,
    ctaText: form.ctaText.trim() || undefined,
    ctaLink: form.ctaLink.trim() || undefined,
    layoutType: form.layoutType,
    active: form.active,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
    sortOrder: Number.isFinite(form.sortOrder) ? form.sortOrder : 0,
  })

  const stagedToConfirm = () =>
    staged.slice(0, Math.max(0, slotCount - existingImages.length))

  /** Signs and uploads one staged file, returning its Cloudinary publicId. */
  const uploadStagedFile = async (item: StagedUpload) => {
    const signed = await signUpload({
      fileName: item.file.name,
      fileSize: item.file.size,
      mimeType: item.file.type,
      resourceType: 'image',
    })

    const body = new FormData()
    body.append('file', item.file)
    body.append('api_key', signed.apiKey)
    body.append('timestamp', String(signed.timestamp))
    body.append('signature', signed.signature)
    body.append('upload_preset', signed.uploadPreset)

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
      { method: 'POST', body },
    )
    const uploaded: { public_id?: string } = await res.json()
    if (!uploaded.public_id) {
      throw new Error(`Cloudinary upload failed for ${item.file.name}`)
    }
    return uploaded.public_id
  }

  /** Uploads and confirms the staged files that fit the current layout. */
  const confirmPending = async (blockId: string) => {
    const items = stagedToConfirm()
    const confirmed: ContentAsset[] = []

    setUploading(true)
    try {
      for (const item of items) {
        const publicId = await uploadStagedFile(item)
        confirmed.push(
          await confirmUpload({
            publicId,
            entityId: blockId,
            entityType: 'ContentBlock',
            altText: `${form.title || 'Promotion'} image`,
            resourceType: 'image',
            draft: true,
          }),
        )
      }
    } finally {
      setUploading(false)
    }

    return { confirmed, items }
  }

  /** Drops confirmed staged files now that the draft has been saved. */
  const completeStaged = (items: StagedUpload[]) => {
    const urls = new Set(items.map((item) => item.previewUrl))
    urls.forEach((url) => URL.revokeObjectURL(url))
    setStaged((current) =>
      current.filter((item) => !urls.has(item.previewUrl)),
    )
  }

  const saveDraftValues = async (blockId: string) => {
    const { confirmed, items } = await confirmPending(blockId)
    const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
    await saveDraft({ id: blockId, ...formPayload(), assetIds: nextMediaIds })
    setMediaIds(nextMediaIds)
    completeStaged(items)
  }

  const slotsForLayout = (layout: PromotionLayout) =>
    layout === 'three-grid'
      ? 3
      : layout === 'single-wide'
        ? 1
        : MAX_CAROUSEL_IMAGES

  /** How many images a layout switch would drop. */
  const countDroppedForLayout = (next: PromotionLayout) =>
    Math.max(
      0,
      existingImages.length + staged.length - slotsForLayout(next),
    )

  const applyLayoutChange = (next: PromotionLayout) => {
    const slots = slotsForLayout(next)
    const keptExisting = existingImages.slice(0, slots)
    const stagedSlots = Math.max(0, slots - keptExisting.length)
    const dropped = staged.slice(stagedSlots)

    const keepIds = new Set(keptExisting.map((asset) => asset.id))
    const knownIds = new Set(existingImages.map((asset) => asset.id))
    setMediaIds((current) =>
      current.filter((id) => keepIds.has(id) || !knownIds.has(id)),
    )

    const dropUrls = dropped.map((item) => item.previewUrl)
    dropUrls.forEach((url) => URL.revokeObjectURL(url))
    setStaged((current) =>
      current.filter((item) => !dropUrls.includes(item.previewUrl)),
    )
    updateForm('layoutType', next)
  }

  const requestLayoutChange = (next: PromotionLayout) => {
    if (next === form.layoutType) return
    const removed = countDroppedForLayout(next)
    if (removed === 0) {
      updateForm('layoutType', next)
      return
    }
    setLayoutConfirm({ next, removed })
  }

  const handleSave = async () => {
    try {
      if (activeBlock) {
        await saveDraftValues(activeBlock.id)
        setReloadKey((key) => key + 1)
        await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
        toast.success('Draft saved — not live yet')
        setEditing(undefined)
        clearStaged()
        return
      }

      const created = await createBlock({
        section: `promotion-${Date.now()}`,
        type: 'promotion',
        ...formPayload(),
      })
      const { confirmed, items } = await confirmPending(created.id)
      const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
      await saveDraft({
        id: created.id,
        ...formPayload(),
        assetIds: nextMediaIds,
      })
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('Promotion draft created — not live yet')
      setEditing(undefined)
      completeStaged(items)
    } catch (err) {
      toast.error(errorMessage(err, 'Request failed'))
    }
  }

  const handlePublish = async () => {
    if (!activeBlock) return
    try {
      await saveDraftValues(activeBlock.id)
      await publishBlock({ id: activeBlock.id })
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('Promotion published')
      setEditing(undefined)
      clearStaged()
    } catch (err) {
      toast.error(errorMessage(err, 'Publish failed'))
    }
  }

  const handleDiscard = async () => {
    if (!activeBlock) return
    try {
      const result = await discardDraft({ id: activeBlock.id })
      setDiscardOpen(false)
      setEditing(undefined)
      clearStaged()
      toast.success(
        result.deleted
          ? 'Draft discarded — the promotion was deleted'
          : 'Draft discarded',
      )
    } catch (err) {
      toast.error(errorMessage(err, 'Discard failed'))
    }
  }

  /**
   * Saves the current form before previewing. A new promotion is created with
   * the existing create flow first so the preview has a block to read.
   */
  const preparePreview = async () => {
    let blockId = activeBlock?.id
    let nextMediaIds = mediaIds
    let confirmedItems: StagedUpload[] = []

    if (!blockId) {
      const created = await createBlock({
        section: `promotion-${Date.now()}`,
        type: 'promotion',
        ...formPayload(),
      })
      const { confirmed, items } = await confirmPending(created.id)
      nextMediaIds = [...nextMediaIds, ...confirmed.map((asset) => asset.id)]
      confirmedItems = items
      setEditing({ ...created, assets: confirmed })
      blockId = created.id
    } else {
      const { confirmed, items } = await confirmPending(blockId)
      nextMediaIds = [...nextMediaIds, ...confirmed.map((asset) => asset.id)]
      confirmedItems = items
    }

    await saveDraft({ id: blockId, ...formPayload(), assetIds: nextMediaIds })
    setMediaIds(nextMediaIds)
    completeStaged(confirmedItems)
    await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
  }

  const handlePreview = () => {
    setPreviewOpen(true)
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteBlock({ id: deleting.id })
      toast.success('Promotion deleted')
      setDeleting(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Delete failed'))
    }
  }

  const busy =
    uploading || isCreating || isSavingDraft || isPublishing || isDiscarding
  const editorOpen = editing !== undefined

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/content"
            aria-label="Back to content"
            className="flex size-8 items-center justify-center border border-border transition-colors hover:bg-muted"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="font-le-jour text-3xl tracking-wide uppercase">
              Promotions
            </h1>
            <p className="text-sm text-muted-foreground">
              Promotional grids shown on the homepage.
            </p>
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 size-4" />
          New Promotion
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All promotions</CardTitle>
          <CardDescription>
            {promotions.length} promotion{promotions.length === 1 ? '' : 's'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Promotion</TableHead>
                <TableHead>Layout</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead className="text-right">Order</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Loading promotions…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && promotions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No promotions yet. Create one to get started.
                  </TableCell>
                </TableRow>
              )}
              {promotions.map((block) => {
                const image = sortImages(block.assets)[0]
                return (
                  <TableRow key={block.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="relative size-12 shrink-0 overflow-hidden bg-muted">
                          {image ? (
                            <Image
                              src={image.publicId}
                              alt={image.altText ?? block.title ?? 'Promotion'}
                              fill
                              sizes="48px"
                              className="object-cover"
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                              No media
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="font-medium">
                            {block.title || 'Untitled promotion'}
                          </p>
                          {block.subtitle && (
                            <p className="max-w-xs truncate text-xs text-muted-foreground">
                              {block.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {LAYOUT_LABELS[(block.layoutType as PromotionLayout) ?? 'three-grid'] ??
                          'Three Grid'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={block.active ? 'default' : 'secondary'}>
                          {block.active ? 'Active' : 'Inactive'}
                        </Badge>
                        {block.hasDraft && (
                          <Badge variant="outline">
                            {block.publishedAt ? 'Draft' : 'Draft — not live'}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {block.startsAt || block.endsAt
                        ? `${formatDate(block.startsAt)} – ${formatDate(block.endsAt)}`
                        : 'Always on'}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {block.sortOrder}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${block.title || 'promotion'}`}
                          onClick={() => openEdit(block)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${block.title || 'promotion'}`}
                          onClick={() => setDeleting(block)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={editorOpen} onOpenChange={(open) => !open && closeEditor()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              {activeBlock ? 'Edit promotion' : 'New promotion'}
              {activeBlock?.hasDraft && (
                <Badge variant="outline">Draft — not live</Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              Configure the promotion copy, layout, schedule, and images.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-title">Title</Label>
                <Input
                  id="promotion-title"
                  value={form.title}
                  onChange={(e) => updateForm('title', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-subtitle">Subtitle</Label>
                <Input
                  id="promotion-subtitle"
                  value={form.subtitle}
                  onChange={(e) => updateForm('subtitle', e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-cta-text">Button Text</Label>
                <Input
                  id="promotion-cta-text"
                  value={form.ctaText}
                  onChange={(e) => updateForm('ctaText', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-cta-link">Button Link</Label>
                <Input
                  id="promotion-cta-link"
                  value={form.ctaLink}
                  onChange={(e) => updateForm('ctaLink', e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-layout">Layout</Label>
                <Select
                  items={LAYOUT_ITEMS}
                  value={form.layoutType}
                  onValueChange={(value) => {
                    if (value)
                      requestLayoutChange(value as PromotionLayout)
                  }}
                >
                  <SelectTrigger id="promotion-layout" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAYOUT_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-sort">Sort Order</Label>
                <Input
                  id="promotion-sort"
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) =>
                    updateForm('sortOrder', Number(e.target.value))
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-starts">Show From</Label>
                <Input
                  id="promotion-starts"
                  type="date"
                  value={form.startsAt}
                  onChange={(e) => updateForm('startsAt', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="promotion-ends">Hide After</Label>
                <Input
                  id="promotion-ends"
                  type="date"
                  value={form.endsAt}
                  onChange={(e) => updateForm('endsAt', e.target.value)}
                />
              </div>
            </div>

            <Label htmlFor="promotion-active">
              <Checkbox
                id="promotion-active"
                checked={form.active}
                onCheckedChange={(checked) => updateForm('active', checked)}
              />
              Active
            </Label>

            <div className="flex flex-col gap-4 border-t pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">Images</p>
                <p className="text-xs text-muted-foreground">
                  {form.layoutType === 'three-grid'
                    ? 'Exactly 3 images'
                    : form.layoutType === 'single-wide'
                      ? '1 image'
                      : `Up to ${MAX_CAROUSEL_IMAGES} images`}
                </p>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                multiple={form.layoutType === 'carousel'}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFiles(Array.from(e.target.files))
                    e.target.value = ''
                  }
                }}
              />

              <div
                className={cn(
                  'grid gap-4',
                  form.layoutType === 'three-grid'
                    ? 'grid-cols-3'
                    : form.layoutType === 'single-wide'
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-3',
                )}
              >
                {visibleImages.map((image) => {
                  const isPending = 'previewUrl' in image
                  return (
                    <MediaTile
                      key={isPending ? image.previewUrl : image.publicId}
                      src={isPending ? image.previewUrl : image.publicId}
                      alt={
                        isPending
                          ? image.fileName
                          : image.altText ?? 'Promotion image'
                      }
                      unoptimized={isPending}
                      onRemove={() =>
                        isPending
                          ? handleRemoveStaged(image.previewUrl)
                          : void handleRemoveAsset(image)
                      }
                    />
                  )
                })}

                {Array.from({ length: placeholderCount }).map((_, index) => (
                  <AddTile
                    key={`placeholder-${index}`}
                    label={uploading ? 'Uploading…' : `Add image`}
                    onClick={() => imageInputRef.current?.click()}
                    disabled={busy}
                  />
                ))}

                {form.layoutType === 'carousel' && canAddImage && (
                  <AddTile
                    label={uploading ? 'Uploading…' : 'Add image'}
                    onClick={() => imageInputRef.current?.click()}
                    disabled={busy}
                  />
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="flex-wrap">
            <Button variant="outline" onClick={closeEditor} disabled={busy}>
              Cancel
            </Button>
            <Button variant="outline" onClick={handlePreview} disabled={busy}>
              Preview
            </Button>
            {activeBlock && (
              <Button
                variant="outline"
                onClick={() => setDiscardOpen(true)}
                disabled={busy || !activeBlock.hasDraft}
              >
                Discard Draft
              </Button>
            )}
            {activeBlock && (
              <Button
                variant="outline"
                onClick={() => void handlePublish()}
                disabled={busy}
              >
                {isPublishing ? 'Publishing…' : 'Publish'}
              </Button>
            )}
            <Button onClick={() => void handleSave()} disabled={busy}>
              {isCreating || isSavingDraft
                ? 'Saving…'
                : activeBlock
                  ? 'Save Draft'
                  : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PreviewSheet
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        path="/"
        saveDraft={preparePreview}
        reloadKey={reloadKey}
      />

      <Dialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard draft?</DialogTitle>
            <DialogDescription>
              The unpublished changes to “
              {activeBlock?.title || 'this promotion'}” will be lost. Live
              content stays as it is.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDiscardOpen(false)}
              disabled={isDiscarding}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDiscard()}
              disabled={isDiscarding}
            >
              {isDiscarding ? 'Discarding…' : 'Discard'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete promotion?</DialogTitle>
            <DialogDescription>
              This removes “{deleting?.title || 'Untitled promotion'}”
              permanently. Its images will also be deleted. This action cannot
              be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleDelete()}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={layoutConfirm !== null}
        onOpenChange={(open) => !open && setLayoutConfirm(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch layout?</DialogTitle>
            <DialogDescription>
              Switching layout will remove {layoutConfirm?.removed} file
              {layoutConfirm?.removed === 1 ? '' : 's'} that no longer fit.
              Continue?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLayoutConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (layoutConfirm) applyLayoutChange(layoutConfirm.next)
                setLayoutConfirm(null)
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
