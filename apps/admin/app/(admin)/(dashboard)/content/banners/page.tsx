'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Film,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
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
import { errorMessage } from '@/lib/utils'

type BannerLayout = 'full-image' | 'video'
type TextPosition = 'bottom-left' | 'bottom-center' | 'center' | 'bottom-right'

interface BannerForm {
  title: string
  subtitle: string
  ctaText: string
  ctaLink: string
  layoutType: BannerLayout
  textPosition: TextPosition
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
  resourceType: 'image' | 'video'
}

const LAYOUT_ITEMS: Array<{ value: BannerLayout; label: string }> = [
  { value: 'full-image', label: 'Full Image' },
  { value: 'video', label: 'Video Background' },
]

const POSITION_ITEMS: Array<{ value: TextPosition; label: string }> = [
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-center', label: 'Bottom Center' },
  { value: 'center', label: 'Center' },
  { value: 'bottom-right', label: 'Bottom Right' },
]

const EMPTY_FORM: BannerForm = {
  title: '',
  subtitle: '',
  ctaText: '',
  ctaLink: '',
  layoutType: 'full-image',
  textPosition: 'bottom-left',
  active: true,
  startsAt: '',
  endsAt: '',
  sortOrder: 0,
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const MAX_VIDEO_SIZE = 50 * 1024 * 1024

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

/** Banner section editor — lists and manages multiple `type = 'banner'` blocks. */
export default function BannersPage() {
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

  const banners = useMemo(
    () =>
      (blocks ?? [])
        .filter((block) => block.type === 'banner')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [blocks],
  )

  const [editing, setEditing] = useState<ContentBlock | null | undefined>(
    undefined,
  ) // undefined = closed, null = create, block = edit
  const [form, setForm] = useState<BannerForm>(EMPTY_FORM)
  const [staged, setStaged] = useState<StagedUpload[]>([])
  const [mediaIds, setMediaIds] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [layoutConfirm, setLayoutConfirm] = useState<{
    next: BannerLayout
    removed: number
  } | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [deleting, setDeleting] = useState<ContentBlock | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)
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
      layoutType: (resolved.layoutType as BannerLayout) || 'full-image',
      textPosition: (resolved.textPosition as TextPosition) || 'bottom-left',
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

  const updateForm = <K extends keyof BannerForm,>(
    key: K,
    value: BannerForm[K],
  ) => setForm((current) => ({ ...current, [key]: value }))

  const activeBlock = editing && editing !== null ? editing : null
  const assetsById = new Map(
    (activeBlock?.assets ?? []).map((asset) => [asset.id, asset]),
  )
  const mediaAssets = mediaIds
    .map((id) => assetsById.get(id))
    .filter((asset): asset is ContentAsset => Boolean(asset))
  const existingImages = mediaAssets.filter(
    (asset) => asset.resourceType !== 'video',
  )
  const existingVideo = mediaAssets.find(
    (asset) => asset.resourceType === 'video',
  )
  const stagedImages = staged.filter((item) => item.resourceType === 'image')
  const stagedVideo = staged.find((item) => item.resourceType === 'video')
  const canAddImage = existingImages.length + stagedImages.length < 1

  const handleFiles = (files: File[], resourceType: 'image' | 'video') => {
    const isVideo = resourceType === 'video'
    const allowedTypes = isVideo ? VIDEO_TYPES : IMAGE_TYPES
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE
    const valid = files.filter(
      (file) => allowedTypes.includes(file.type) && file.size <= maxSize,
    )
    if (valid.length !== files.length) {
      toast.error(
        isVideo
          ? 'Unsupported video. Use MP4, WebM or MOV under 50MB.'
          : 'Unsupported image. Use JPEG, PNG or WebP under 10MB.',
      )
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
        resourceType,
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
      toast.success('Asset removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove asset')
    }
  }

  const formPayload = () => ({
    title: form.title.trim() || undefined,
    subtitle: form.subtitle.trim() || undefined,
    ctaText: form.ctaText.trim() || undefined,
    ctaLink: form.ctaLink.trim() || undefined,
    layoutType: form.layoutType,
    textPosition: form.textPosition,
    active: form.active,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
    sortOrder: Number.isFinite(form.sortOrder) ? form.sortOrder : 0,
  })

  const stagedToConfirm = () => {
    const imagesToConfirm = stagedImages.slice(
      0,
      Math.max(0, 1 - existingImages.length),
    )
    const videosToConfirm =
      form.layoutType === 'video' && stagedVideo ? [stagedVideo] : []
    return [...imagesToConfirm, ...videosToConfirm]
  }

  /** Signs and uploads one staged file, returning its Cloudinary publicId. */
  const uploadStagedFile = async (item: StagedUpload) => {
    const signed = await signUpload({
      fileName: item.file.name,
      fileSize: item.file.size,
      mimeType: item.file.type,
      resourceType: item.resourceType,
    })

    const body = new FormData()
    body.append('file', item.file)
    body.append('api_key', signed.apiKey)
    body.append('timestamp', String(signed.timestamp))
    body.append('signature', signed.signature)
    body.append('upload_preset', signed.uploadPreset)

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/${item.resourceType}/upload`,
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
            altText: `${form.title || 'Banner'} ${item.resourceType}`,
            resourceType: item.resourceType,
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

  /** Switching away from the video layout drops the video(s). */
  const countDroppedForLayout = (next: BannerLayout) => {
    if (next === 'video') return 0
    return (existingVideo ? 1 : 0) + (stagedVideo ? 1 : 0)
  }

  const applyLayoutChange = (next: BannerLayout) => {
    if (next !== 'video') {
      if (existingVideo) {
        setMediaIds((current) => current.filter((id) => id !== existingVideo.id))
      }
      if (stagedVideo) {
        URL.revokeObjectURL(stagedVideo.previewUrl)
        setStaged((current) =>
          current.filter((item) => item.previewUrl !== stagedVideo.previewUrl),
        )
      }
    }
    updateForm('layoutType', next)
  }

  const requestLayoutChange = (next: BannerLayout) => {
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
        section: `banner-${Date.now()}`,
        type: 'banner',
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
      toast.success('Banner draft created — not live yet')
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
      toast.success('Banner published')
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
          ? 'Draft discarded — the banner was deleted'
          : 'Draft discarded',
      )
    } catch (err) {
      toast.error(errorMessage(err, 'Discard failed'))
    }
  }

  /**
   * Saves the current form before previewing. A new banner is created with the
   * existing create flow first so the preview has a block to read.
   */
  const preparePreview = async () => {
    let blockId = activeBlock?.id
    let nextMediaIds = mediaIds
    let confirmedItems: StagedUpload[] = []

    if (!blockId) {
      const created = await createBlock({
        section: `banner-${Date.now()}`,
        type: 'banner',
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
      toast.success('Banner deleted')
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
              Banners
            </h1>
            <p className="text-sm text-muted-foreground">
              Full-width banners shown across the storefront.
            </p>
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 size-4" />
          New Banner
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All banners</CardTitle>
          <CardDescription>
            {banners.length} banner{banners.length === 1 ? '' : 's'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Banner</TableHead>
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
                    Loading banners…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && banners.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No banners yet. Create one to get started.
                  </TableCell>
                </TableRow>
              )}
              {banners.map((block) => {
                const image = block.assets.find((a) => a.resourceType !== 'video')
                return (
                  <TableRow key={block.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="relative size-12 shrink-0 overflow-hidden bg-muted">
                          {image ? (
                            <Image
                              src={image.publicId}
                              alt={image.altText ?? block.title ?? 'Banner'}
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
                          <p className="font-medium">{block.title || 'Untitled banner'}</p>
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
                        {block.layoutType === 'video' ? 'Video' : 'Full image'}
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
                          aria-label={`Edit ${block.title || 'banner'}`}
                          onClick={() => openEdit(block)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${block.title || 'banner'}`}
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
              {activeBlock ? 'Edit banner' : 'New banner'}
              {activeBlock?.hasDraft && (
                <Badge variant="outline">Draft — not live</Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              Configure the banner copy, layout, schedule, and media.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-title">Title</Label>
                <Input
                  id="banner-title"
                  value={form.title}
                  onChange={(e) => updateForm('title', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-subtitle">Subtitle</Label>
                <Input
                  id="banner-subtitle"
                  value={form.subtitle}
                  onChange={(e) => updateForm('subtitle', e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-cta-text">Button Text</Label>
                <Input
                  id="banner-cta-text"
                  value={form.ctaText}
                  onChange={(e) => updateForm('ctaText', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-cta-link">Button Link</Label>
                <Input
                  id="banner-cta-link"
                  value={form.ctaLink}
                  onChange={(e) => updateForm('ctaLink', e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-layout">Layout</Label>
                <Select
                  items={LAYOUT_ITEMS}
                  value={form.layoutType}
                  onValueChange={(value) => {
                    if (value) requestLayoutChange(value as BannerLayout)
                  }}
                >
                  <SelectTrigger id="banner-layout" className="w-full">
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
                <Label htmlFor="banner-position">Text Position</Label>
                <Select
                  items={POSITION_ITEMS}
                  value={form.textPosition}
                  onValueChange={(value) => {
                    if (value) updateForm('textPosition', value as TextPosition)
                  }}
                >
                  <SelectTrigger id="banner-position" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {POSITION_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-starts">Show From</Label>
                <Input
                  id="banner-starts"
                  type="date"
                  value={form.startsAt}
                  onChange={(e) => updateForm('startsAt', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-ends">Hide After</Label>
                <Input
                  id="banner-ends"
                  type="date"
                  value={form.endsAt}
                  onChange={(e) => updateForm('endsAt', e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="banner-sort">Sort Order</Label>
                <Input
                  id="banner-sort"
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => updateForm('sortOrder', Number(e.target.value))}
                />
              </div>
            </div>

            <Label htmlFor="banner-active">
              <Checkbox
                id="banner-active"
                checked={form.active}
                onCheckedChange={(checked) => updateForm('active', checked)}
              />
              Active
            </Label>

            <div className="flex flex-col gap-4 border-t pt-4">
              <p className="text-sm font-medium">Media</p>

              <input
                ref={imageInputRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFiles(Array.from(e.target.files), 'image')
                    e.target.value = ''
                  }
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept={VIDEO_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFiles(Array.from(e.target.files), 'video')
                    e.target.value = ''
                  }
                }}
              />

              {form.layoutType === 'video' && (
                <div className="flex flex-col gap-2">
                  <Label>Video</Label>
                  {existingVideo || stagedVideo ? (
                    <div className="relative aspect-video overflow-hidden bg-black">
                      {stagedVideo ? (
                        <video
                          src={stagedVideo.previewUrl}
                          controls
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-white/70">
                          <Film className="size-8" />
                          <span className="px-4 text-center text-xs break-all">
                            {existingVideo?.publicId}
                          </span>
                        </div>
                      )}
                      <button
                        type="button"
                        aria-label="Remove video"
                        onClick={() =>
                          stagedVideo
                            ? handleRemoveStaged(stagedVideo.previewUrl)
                            : existingVideo && void handleRemoveAsset(existingVideo)
                        }
                        className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      disabled={busy}
                      className="flex flex-col items-center justify-center gap-2 border border-dashed border-gray-300 bg-muted px-6 py-10 text-center transition-colors hover:border-black disabled:opacity-50"
                    >
                      <Upload className="size-5" />
                      <span className="text-sm font-medium">
                        {uploading ? 'Uploading…' : 'Upload video'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        MP4, WebM or MOV — max 50MB
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label>
                  {form.layoutType === 'video' ? 'Mobile Fallback Image' : 'Banner Image'}
                </Label>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {existingImages.map((asset) => (
                    <div
                      key={asset.id}
                      className="relative aspect-square overflow-hidden bg-muted"
                    >
                      <Image
                        src={asset.publicId}
                        alt={asset.altText ?? 'Banner image'}
                        fill
                        sizes="(max-width: 768px) 50vw, 25vw"
                        className="object-cover"
                      />
                      <button
                        type="button"
                        aria-label="Remove image"
                        onClick={() => void handleRemoveAsset(asset)}
                        className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {stagedImages.map((item) => (
                    <div
                      key={item.previewUrl}
                      className="relative aspect-square overflow-hidden bg-muted"
                    >
                      <Image
                        src={item.previewUrl}
                        alt={item.fileName}
                        fill
                        unoptimized
                        sizes="(max-width: 768px) 50vw, 25vw"
                        className="object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${item.fileName}`}
                        onClick={() => handleRemoveStaged(item.previewUrl)}
                        className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {canAddImage && (
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={busy}
                      className="flex aspect-square flex-col items-center justify-center gap-2 border border-dashed border-gray-300 bg-muted transition-colors hover:border-black disabled:opacity-50"
                    >
                      <Upload className="size-5" />
                      <span className="px-2 text-center text-xs text-muted-foreground">
                        {uploading ? 'Uploading…' : 'Add image'}
                      </span>
                    </button>
                  )}
                </div>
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
              The unpublished changes to “{activeBlock?.title || 'this banner'}”
              will be lost. Live content stays as it is.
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

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete banner?</DialogTitle>
            <DialogDescription>
              This removes “{deleting?.title || 'Untitled banner'}” permanently.
              Its media will also be deleted. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={isDeleting}>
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
