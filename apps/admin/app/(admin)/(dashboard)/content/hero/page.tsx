'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Film, Plus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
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
  resolveContentDraft,
  useConfirmContentUpload,
  useContentBlocks,
  useCreateContentBlock,
  useDeleteUpload,
  useDiscardDraft,
  usePublishContentBlock,
  useSaveDraft,
  useSignUpload,
  type ContentAsset,
  type ContentBlock,
} from '@/lib/hooks/use-admin-content'

type HeroLayout = 'single' | 'carousel' | 'video'
type TextPosition = 'bottom-left' | 'bottom-center' | 'center' | 'bottom-right'

interface HeroForm {
  title: string
  subtitle: string
  ctaText: string
  ctaLink: string
  layoutType: HeroLayout
  textPosition: TextPosition
  active: boolean
  startsAt: string
  endsAt: string
}

/** A picked file held locally until the draft is saved. */
interface StagedUpload {
  file: File
  previewUrl: string
  fileName: string
  resourceType: 'image' | 'video'
}

const LAYOUT_ITEMS: Array<{ value: HeroLayout; label: string }> = [
  { value: 'single', label: 'Single Image' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'video', label: 'Video Background' },
]

const POSITION_ITEMS: Array<{ value: TextPosition; label: string }> = [
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-center', label: 'Bottom Center' },
  { value: 'center', label: 'Center' },
  { value: 'bottom-right', label: 'Bottom Right' },
]

const EMPTY_FORM: HeroForm = {
  title: '',
  subtitle: '',
  ctaText: '',
  ctaLink: '',
  layoutType: 'single',
  textPosition: 'bottom-left',
  active: true,
  startsAt: '',
  endsAt: '',
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const MAX_CAROUSEL_IMAGES = 5
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const MAX_VIDEO_SIZE = 50 * 1024 * 1024

function toDateInput(value?: string | null) {
  return value ? value.slice(0, 10) : ''
}

function toHeroForm(block: ContentBlock): HeroForm {
  return {
    title: block.title ?? '',
    subtitle: block.subtitle ?? '',
    ctaText: block.ctaText ?? '',
    ctaLink: block.ctaLink ?? '',
    layoutType: (block.layoutType as HeroLayout) || 'single',
    textPosition: (block.textPosition as TextPosition) || 'bottom-left',
    active: block.active,
    startsAt: toDateInput(block.startsAt),
    endsAt: toDateInput(block.endsAt),
  }
}

/** Hero section editor — creates or updates the single `type = 'hero'` block. */
export default function HeroEditorPage() {
  const queryClient = useQueryClient()
  const { data: blocks, isLoading } = useContentBlocks()
  const { mutateAsync: createBlock, isPending: isCreating } =
    useCreateContentBlock()
  const { mutateAsync: saveDraft, isPending: isSavingDraft } = useSaveDraft()
  const { mutateAsync: publishBlock, isPending: isPublishing } =
    usePublishContentBlock()
  const { mutateAsync: discardDraft, isPending: isDiscarding } =
    useDiscardDraft()
  const { mutateAsync: signUpload } = useSignUpload()
  const { mutateAsync: confirmUpload } = useConfirmContentUpload()
  const { mutateAsync: deleteUpload } = useDeleteUpload()

  const hero = useMemo(
    () => blocks?.find((block) => block.type === 'hero'),
    [blocks],
  )
  const resolvedHero = useMemo(
    () => (hero ? resolveContentDraft(hero) : undefined),
    [hero],
  )

  const [form, setForm] = useState<HeroForm>(EMPTY_FORM)
  const [staged, setStaged] = useState<StagedUpload[]>([])
  const [mediaIds, setMediaIds] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [layoutConfirm, setLayoutConfirm] = useState<{
    next: HeroLayout
    removed: number
  } | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [initialisedFor, setInitialisedFor] = useState<string | undefined>(
    undefined,
  )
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

  useEffect(() => {
    if (!blocks) return
    const key = hero?.id ?? 'new'
    if (initialisedFor === key) return

    setForm(resolvedHero ? toHeroForm(resolvedHero) : EMPTY_FORM)
    setMediaIds(resolvedHero?.assets.map((asset) => asset.id) ?? [])
    stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setStaged([])
    setInitialisedFor(key)
  }, [blocks, hero, resolvedHero, initialisedFor])

  const updateForm = <K extends keyof HeroForm,>(
    key: K,
    value: HeroForm[K],
  ) => setForm((current) => ({ ...current, [key]: value }))

  const assetsById = useMemo(
    () => new Map((hero?.assets ?? []).map((asset) => [asset.id, asset])),
    [hero],
  )
  const mediaAssets = useMemo(
    () =>
      mediaIds
        .map((id) => assetsById.get(id))
        .filter((asset): asset is ContentAsset => Boolean(asset)),
    [mediaIds, assetsById],
  )
  const existingImages = useMemo(
    () => mediaAssets.filter((asset) => asset.resourceType !== 'video'),
    [mediaAssets],
  )
  const existingVideo = useMemo(
    () => mediaAssets.find((asset) => asset.resourceType === 'video'),
    [mediaAssets],
  )
  const stagedImages = staged.filter((item) => item.resourceType === 'image')
  const stagedVideo = staged.find((item) => item.resourceType === 'video')

  const maxImages = form.layoutType === 'carousel' ? MAX_CAROUSEL_IMAGES : 1
  const imageCount = existingImages.length + stagedImages.length
  const canAddImage = imageCount < maxImages

  const handleFiles = (files: File[], resourceType: 'image' | 'video') => {
    const allowedTypes = resourceType === 'video' ? VIDEO_TYPES : IMAGE_TYPES
    const maxSize = resourceType === 'video' ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE
    const valid = files.filter(
      (file) => allowedTypes.includes(file.type) && file.size <= maxSize,
    )
    if (valid.length !== files.length) {
      toast.error(
        resourceType === 'video'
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

  const clearStaged = () => {
    stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setStaged([])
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
  })

  const stagedToConfirm = () => {
    const remainingImageSlots = Math.max(0, maxImages - existingImages.length)
    const imagesToConfirm = stagedImages.slice(0, remainingImageSlots)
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
            altText: `${form.title || 'Hero'} ${item.resourceType}`,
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

  const saveDraftValues = async () => {
    if (!hero) return
    const { confirmed, items } = await confirmPending(hero.id)
    const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
    await saveDraft({ id: hero.id, ...formPayload(), assetIds: nextMediaIds })
    setMediaIds(nextMediaIds)
    completeStaged(items)
  }

  const layoutImageSlots = (layout: HeroLayout) =>
    layout === 'carousel' ? MAX_CAROUSEL_IMAGES : 1

  /** How many files a layout switch would drop. */
  const countDroppedForLayout = (next: HeroLayout) => {
    const imageSlots = layoutImageSlots(next)
    const imageDrops = Math.max(
      0,
      existingImages.length + stagedImages.length - imageSlots,
    )
    const videoCount = (existingVideo ? 1 : 0) + (stagedVideo ? 1 : 0)
    const videoDrops = next === 'video' ? 0 : videoCount
    return imageDrops + videoDrops
  }

  const applyLayoutChange = (next: HeroLayout) => {
    const imageSlots = layoutImageSlots(next)
    const keptExistingImages = existingImages.slice(0, imageSlots)
    const stagedImageSlots = Math.max(
      0,
      imageSlots - keptExistingImages.length,
    )
    const droppedImages = stagedImages.slice(stagedImageSlots)
    const keepVideo = next === 'video'
    const droppedVideos = keepVideo || !stagedVideo ? [] : [stagedVideo]

    const keepIds = new Set<string>([
      ...keptExistingImages.map((asset) => asset.id),
      ...(keepVideo && existingVideo ? [existingVideo.id] : []),
    ])
    const knownIds = new Set<string>([
      ...existingImages.map((asset) => asset.id),
      ...(existingVideo ? [existingVideo.id] : []),
    ])
    setMediaIds((current) =>
      current.filter((id) => keepIds.has(id) || !knownIds.has(id)),
    )

    const dropUrls = [...droppedImages, ...droppedVideos].map(
      (item) => item.previewUrl,
    )
    dropUrls.forEach((url) => URL.revokeObjectURL(url))
    setStaged((current) =>
      current.filter((item) => !dropUrls.includes(item.previewUrl)),
    )
    updateForm('layoutType', next)
  }

  const requestLayoutChange = (next: HeroLayout) => {
    if (next === form.layoutType) return
    const removed = countDroppedForLayout(next)
    if (removed === 0) {
      updateForm('layoutType', next)
      return
    }
    setLayoutConfirm({ next, removed })
  }

  const applyLiveBlock = (block: ContentBlock) => {
    setForm(toHeroForm(block))
    setMediaIds(
      block.assets.filter((asset) => !asset.draft).map((asset) => asset.id),
    )
  }

  const handleSave = async () => {
    try {
      if (hero) {
        await saveDraftValues()
        setReloadKey((key) => key + 1)
        toast.success('Draft saved — not live yet')
        return
      }

      const created = await createBlock({
        section: 'hero',
        type: 'hero',
        ...formPayload(),
      })
      const { confirmed, items } = await confirmPending(created.id)
      const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
      await saveDraft({
        id: created.id,
        ...formPayload(),
        assetIds: nextMediaIds,
      })
      setMediaIds(nextMediaIds)
      completeStaged(items)
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('Hero draft created — not live yet')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed')
    }
  }

  const handlePublish = async () => {
    if (!hero) return
    try {
      await saveDraftValues()
      const published = await publishBlock({ id: hero.id })
      applyLiveBlock(published)
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('Hero section published')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Publish failed')
    }
  }

  const handleDiscard = async () => {
    if (!hero) return
    try {
      const result = await discardDraft({ id: hero.id })
      setDiscardOpen(false)
      if (result.deleted) {
        setForm(EMPTY_FORM)
        setMediaIds([])
        clearStaged()
        setInitialisedFor('new')
        toast.success('Draft discarded — the hero block was deleted')
        return
      }

      applyLiveBlock({
        ...hero,
        assets: hero.assets.filter((asset) => !asset.draft),
      })
      clearStaged()
      toast.success('Draft discarded')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Discard failed')
    }
  }

  /**
   * Saves the current form before previewing. A brand-new hero is created with
   * the existing create flow first, then its draft is saved.
   */
  const preparePreview = async () => {
    if (hero) {
      await saveDraftValues()
      return
    }

    const created = await createBlock({
      section: 'hero',
      type: 'hero',
      ...formPayload(),
    })
    const { confirmed, items } = await confirmPending(created.id)
    const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
    await saveDraft({ id: created.id, ...formPayload(), assetIds: nextMediaIds })
    setMediaIds(nextMediaIds)
    completeStaged(items)
    await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
  }

  const handlePreview = () => {
    setPreviewOpen(true)
  }

  const isSaving =
    isCreating || isSavingDraft || isPublishing || isDiscarding
  const busy = uploading || isSaving

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading hero section…</p>
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/content"
            aria-label="Back to content"
            className="flex size-8 items-center justify-center border border-border transition-colors hover:bg-muted"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-le-jour text-3xl tracking-wide uppercase">
                Hero Section
              </h1>
              {hero?.hasDraft && (
                <Badge variant="secondary">Draft — not live</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              The first thing visitors see on the homepage.
            </p>
          </div>
        </div>
        <Button onClick={() => void handleSave()} disabled={busy}>
          {isSaving ? 'Saving…' : hero ? 'Save Draft' : 'Create'}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Content</CardTitle>
            <CardDescription>
              Heading, supporting copy, and call to action.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="hero-title">Heading</Label>
              <Input
                id="hero-title"
                value={form.title}
                onChange={(event) => updateForm('title', event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="hero-subtitle">Subheading</Label>
              <Input
                id="hero-subtitle"
                value={form.subtitle}
                onChange={(event) => updateForm('subtitle', event.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="hero-cta-text">Button Text</Label>
                <Input
                  id="hero-cta-text"
                  value={form.ctaText}
                  onChange={(event) =>
                    updateForm('ctaText', event.target.value)
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="hero-cta-link">Button Link</Label>
                <Input
                  id="hero-cta-link"
                  value={form.ctaLink}
                  onChange={(event) =>
                    updateForm('ctaLink', event.target.value)
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Layout & scheduling</CardTitle>
            <CardDescription>
              How the hero renders and when it is visible.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="hero-layout">Layout</Label>
                <Select
                  items={LAYOUT_ITEMS}
                  value={form.layoutType}
                  onValueChange={(value) => {
                    if (value) requestLayoutChange(value as HeroLayout)
                  }}
                >
                  <SelectTrigger id="hero-layout" className="w-full">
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
                <Label htmlFor="hero-position">Text Position</Label>
                <Select
                  items={POSITION_ITEMS}
                  value={form.textPosition}
                  onValueChange={(value) => {
                    if (value) updateForm('textPosition', value as TextPosition)
                  }}
                >
                  <SelectTrigger id="hero-position" className="w-full">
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="hero-starts-at">Show From</Label>
                <Input
                  id="hero-starts-at"
                  type="date"
                  value={form.startsAt}
                  onChange={(event) =>
                    updateForm('startsAt', event.target.value)
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="hero-ends-at">Hide After</Label>
                <Input
                  id="hero-ends-at"
                  type="date"
                  value={form.endsAt}
                  onChange={(event) =>
                    updateForm('endsAt', event.target.value)
                  }
                />
              </div>
            </div>
            <Label htmlFor="hero-active">
              <Checkbox
                id="hero-active"
                checked={form.active}
                onCheckedChange={(checked) => updateForm('active', checked)}
              />
              Active
            </Label>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Media</CardTitle>
          <CardDescription>
            {form.layoutType === 'video'
              ? 'Upload a background video and a fallback image for mobile.'
              : form.layoutType === 'carousel'
                ? `Up to ${MAX_CAROUSEL_IMAGES} carousel images.`
                : 'One full-width background image.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <input
            ref={imageInputRef}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            multiple={form.layoutType === 'carousel'}
            className="hidden"
            onChange={(event) => {
              if (event.target.files?.length) {
                void handleFiles(Array.from(event.target.files), 'image')
                event.target.value = ''
              }
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept={VIDEO_TYPES.join(',')}
            className="hidden"
            onChange={(event) => {
              if (event.target.files?.length) {
                void handleFiles(Array.from(event.target.files), 'video')
                event.target.value = ''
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
                      <span className="text-xs break-all">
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
                    MP4, WebM or MOV — max 10MB
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label>
              {form.layoutType === 'video'
                ? 'Mobile Fallback Image'
                : form.layoutType === 'carousel'
                  ? 'Carousel Images'
                  : 'Background Image'}
            </Label>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {existingImages.map((asset) => (
                <div
                  key={asset.id}
                  className="relative aspect-square overflow-hidden bg-muted"
                >
                  <Image
                    src={asset.publicId}
                    alt={asset.altText ?? 'Hero image'}
                    fill
                    sizes="(max-width: 768px) 50vw, 20vw"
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
                    sizes="(max-width: 768px) 50vw, 20vw"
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
                  {imageCount === 0 ? (
                    <Upload className="size-5" />
                  ) : (
                    <Plus className="size-5" />
                  )}
                  <span className="px-2 text-center text-xs text-muted-foreground">
                    {uploading ? 'Uploading…' : 'Add image'}
                  </span>
                </button>
              )}
            </div>
            {form.layoutType === 'single' && imageCount > 1 && (
              <p className="text-xs text-muted-foreground">
                Single Image layout uses the first image only.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void handleSave()} disabled={busy}>
          {isSaving ? 'Saving…' : hero ? 'Save Draft' : 'Create'}
        </Button>
        <Button variant="outline" onClick={handlePreview} disabled={busy}>
          Preview
        </Button>
        <Button
          variant="outline"
          onClick={() => void handlePublish()}
          disabled={busy || !hero}
        >
          Publish
        </Button>
        <Button
          variant="outline"
          onClick={() => setDiscardOpen(true)}
          disabled={busy || !hero?.hasDraft}
        >
          Discard Draft
        </Button>
        <Link href="/content" className={buttonVariants({ variant: 'ghost' })}>
          Cancel
        </Link>
      </div>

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
              The unpublished changes will be lost. Live content stays as it is.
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
