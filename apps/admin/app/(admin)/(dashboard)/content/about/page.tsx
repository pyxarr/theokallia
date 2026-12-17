'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  ArrowLeft,
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Plus,
  Redo2,
  Undo2,
  Upload,
} from 'lucide-react'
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
import { cn, errorMessage } from '@/lib/utils'

type AboutLayout = 'text-only' | 'text-with-image'

interface AboutForm {
  title: string
  layoutType: AboutLayout
  body: string
  active: boolean
}

/** A picked file held locally until the draft is saved. */
interface StagedUpload {
  file: File
  previewUrl: string
  fileName: string
  resourceType: 'image'
}

const LAYOUT_ITEMS: Array<{ value: AboutLayout; label: string }> = [
  { value: 'text-only', label: 'Text Only' },
  { value: 'text-with-image', label: 'Text With Image' },
]

const EMPTY_FORM: AboutForm = {
  title: '',
  layoutType: 'text-only',
  body: '',
  active: true,
}

function toAboutForm(block: ContentBlock): AboutForm {
  return {
    title: block.title ?? '',
    layoutType: (block.layoutType as AboutLayout) || 'text-only',
    body: block.body ?? '',
    active: block.active,
  }
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn('size-8', active && 'bg-muted text-foreground')}
    >
      {children}
    </Button>
  )
}

/** About section editor — creates or updates the single `type = 'about'` block. */
export default function AboutEditorPage() {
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

  const about = useMemo(
    () => blocks?.find((block) => block.type === 'about'),
    [blocks],
  )
  const resolvedAbout = useMemo(
    () => (about ? resolveContentDraft(about) : undefined),
    [about],
  )

  const [form, setForm] = useState<AboutForm>(EMPTY_FORM)
  const [staged, setStaged] = useState<StagedUpload[]>([])
  const [mediaIds, setMediaIds] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [layoutConfirm, setLayoutConfirm] = useState<{
    next: AboutLayout
    removed: number
  } | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [initialisedFor, setInitialisedFor] = useState<string | undefined>(
    undefined,
  )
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

  const updateForm = <K extends keyof AboutForm,>(
    key: K,
    value: AboutForm[K],
  ) => setForm((current) => ({ ...current, [key]: value }))

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [StarterKit],
      content: resolvedAbout?.body ?? '',
      editorProps: {
        attributes: {
          class: 'min-h-[200px] outline-none',
        },
      },
      onUpdate: ({ editor }) => {
        setForm((current) => ({ ...current, body: editor.getHTML() }))
      },
    },
    [about?.id],
  )

  // useEditor does not re-render on transactions by default in Tiptap v3, so
  // subscribe explicitly to keep the toolbar's active states in sync.
  const toolbar = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold') ?? false,
      italic: editor?.isActive('italic') ?? false,
      heading2: editor?.isActive('heading', { level: 2 }) ?? false,
      heading3: editor?.isActive('heading', { level: 3 }) ?? false,
      bulletList: editor?.isActive('bulletList') ?? false,
      orderedList: editor?.isActive('orderedList') ?? false,
      canUndo: editor?.can().undo() ?? false,
      canRedo: editor?.can().redo() ?? false,
    }),
  })

  useEffect(() => {
    if (!blocks) return
    const key = about?.id ?? 'new'
    if (initialisedFor === key) return

    setForm(resolvedAbout ? toAboutForm(resolvedAbout) : EMPTY_FORM)
    setMediaIds(resolvedAbout?.assets.map((asset) => asset.id) ?? [])
    stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    setStaged([])
    setInitialisedFor(key)
  }, [blocks, about, resolvedAbout, initialisedFor])

  const assetsById = useMemo(
    () => new Map((about?.assets ?? []).map((asset) => [asset.id, asset])),
    [about],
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
  const imageCount = existingImages.length + staged.length
  const canAddImage = imageCount < 1

  const handleFile = (file: File) => {
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE) {
      toast.error('Unsupported image. Use JPEG, PNG or WebP under 10MB.')
      return
    }

    // Hold the raw file locally. Nothing is uploaded until a save runs, so
    // cancelling never leaves stray Cloudinary files behind.
    setStaged((current) => [
      ...current,
      {
        file,
        previewUrl: URL.createObjectURL(file),
        fileName: file.name,
        resourceType: 'image' as const,
      },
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

  const formPayload = () => {
    const bodyHtml = editor?.getHTML() ?? form.body
    return {
      title: form.title.trim() || undefined,
      layoutType: form.layoutType,
      body: bodyHtml && bodyHtml !== '<p></p>' ? bodyHtml : undefined,
      active: form.active,
    }
  }

  const stagedToConfirm = () =>
    staged.slice(0, Math.max(0, 1 - existingImages.length))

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
            altText: `${form.title || 'About'} image`,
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

  const saveDraftValues = async () => {
    if (!about) return
    const { confirmed, items } = await confirmPending(about.id)
    const nextMediaIds = [...mediaIds, ...confirmed.map((asset) => asset.id)]
    await saveDraft({ id: about.id, ...formPayload(), assetIds: nextMediaIds })
    setMediaIds(nextMediaIds)
    completeStaged(items)
  }

  const imageSlotsForLayout = (layout: AboutLayout) =>
    layout === 'text-with-image' ? 1 : 0

  /** How many images a layout switch would drop. */
  const countDroppedForLayout = (next: AboutLayout) =>
    Math.max(0, existingImages.length + staged.length - imageSlotsForLayout(next))

  const applyLayoutChange = (next: AboutLayout) => {
    const slots = imageSlotsForLayout(next)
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

  const requestLayoutChange = (next: AboutLayout) => {
    if (next === form.layoutType) return
    const removed = countDroppedForLayout(next)
    if (removed === 0) {
      updateForm('layoutType', next)
      return
    }
    setLayoutConfirm({ next, removed })
  }

  const applyLiveBlock = (block: ContentBlock) => {
    setForm(toAboutForm(block))
    setMediaIds(
      block.assets.filter((asset) => !asset.draft).map((asset) => asset.id),
    )
    editor?.commands.setContent(block.body ?? '')
  }

  const handleSave = async () => {
    try {
      if (about) {
        await saveDraftValues()
        setReloadKey((key) => key + 1)
        toast.success('Draft saved — not live yet')
        return
      }

      const created = await createBlock({
        section: 'about',
        type: 'about',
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
      toast.success('About draft created — not live yet')
    } catch (err) {
      toast.error(errorMessage(err, 'Request failed'))
    }
  }

  const handlePublish = async () => {
    if (!about) return
    try {
      await saveDraftValues()
      const published = await publishBlock({ id: about.id })
      applyLiveBlock(published)
      await queryClient.invalidateQueries({ queryKey: ['content-blocks'] })
      toast.success('About section published')
    } catch (err) {
      toast.error(errorMessage(err, 'Publish failed'))
    }
  }

  const handleDiscard = async () => {
    if (!about) return
    try {
      const result = await discardDraft({ id: about.id })
      setDiscardOpen(false)
      if (result.deleted) {
        setForm(EMPTY_FORM)
        setMediaIds([])
        clearStaged()
        setInitialisedFor('new')
        editor?.commands.setContent('')
        toast.success('Draft discarded — the about block was deleted')
        return
      }

      applyLiveBlock({
        ...about,
        assets: about.assets.filter((asset) => !asset.draft),
      })
      clearStaged()
      toast.success('Draft discarded')
    } catch (err) {
      toast.error(errorMessage(err, 'Discard failed'))
    }
  }

  /**
   * Saves the current form before previewing. A brand-new about section is
   * created with the existing create flow first, then its draft is saved.
   */
  const preparePreview = async () => {
    if (about) {
      await saveDraftValues()
      return
    }

    const created = await createBlock({
      section: 'about',
      type: 'about',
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
    return (
      <p className="text-sm text-muted-foreground">Loading about section…</p>
    )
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
                About Section
              </h1>
              {about?.hasDraft && (
                <Badge variant="secondary">Draft — not live</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              The brand story shown on the about page.
            </p>
          </div>
        </div>
        <Button onClick={() => void handleSave()} disabled={busy}>
          {isSaving ? 'Saving…' : about ? 'Save Draft' : 'Create'}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Heading</CardTitle>
            <CardDescription>
              The section heading and how the content is laid out.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="about-title">Heading</Label>
              <Input
                id="about-title"
                value={form.title}
                onChange={(event) => updateForm('title', event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="about-layout">Layout</Label>
              <Select
                items={LAYOUT_ITEMS}
                value={form.layoutType}
                onValueChange={(value) => {
                  if (value) requestLayoutChange(value as AboutLayout)
                }}
              >
                <SelectTrigger id="about-layout" className="w-full">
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
            <Label htmlFor="about-active">
              <Checkbox
                id="about-active"
                checked={form.active}
                onCheckedChange={(checked) => updateForm('active', checked)}
              />
              Active
            </Label>
          </CardContent>
        </Card>

        {form.layoutType === 'text-with-image' && (
          <Card>
            <CardHeader>
              <CardTitle>Side Image</CardTitle>
              <CardDescription>
                Shown beside the content on larger screens.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <input
                ref={imageInputRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(event) => {
                  if (event.target.files?.[0]) {
                    handleFile(event.target.files[0])
                    event.target.value = ''
                  }
                }}
              />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {existingImages.map((asset) => (
                  <div
                    key={asset.id}
                    className="relative aspect-square overflow-hidden bg-muted"
                  >
                    <Image
                      src={asset.publicId}
                      alt={asset.altText ?? 'About image'}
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
                {staged.map((item) => (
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
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Content</CardTitle>
          <CardDescription>
            The rich text body of the about section.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Label>Content</Label>
          <div className="border border-border">
            {editor && (
              <div className="flex flex-wrap items-center gap-1 border-b border-border p-2">
                <ToolbarButton
                  label="Bold"
                  active={toolbar?.bold}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                >
                  <Bold className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Italic"
                  active={toolbar?.italic}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                >
                  <Italic className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Heading 2"
                  active={toolbar?.heading2}
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                >
                  <Heading2 className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Heading 3"
                  active={toolbar?.heading3}
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 3 }).run()
                  }
                >
                  <Heading3 className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Bullet list"
                  active={toolbar?.bulletList}
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                >
                  <List className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Ordered list"
                  active={toolbar?.orderedList}
                  onClick={() =>
                    editor.chain().focus().toggleOrderedList().run()
                  }
                >
                  <ListOrdered className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Undo"
                  disabled={!toolbar?.canUndo}
                  onClick={() => editor.chain().focus().undo().run()}
                >
                  <Undo2 className="size-4" />
                </ToolbarButton>
                <ToolbarButton
                  label="Redo"
                  disabled={!toolbar?.canRedo}
                  onClick={() => editor.chain().focus().redo().run()}
                >
                  <Redo2 className="size-4" />
                </ToolbarButton>
              </div>
            )}
            <EditorContent
              editor={editor}
              className="p-4 [&_.ProseMirror]:min-h-[200px] [&_.ProseMirror]:outline-none [&_.ProseMirror_h2]:mt-4 [&_.ProseMirror_h2]:mb-2 [&_.ProseMirror_h2]:text-xl [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h3]:mt-3 [&_.ProseMirror_h3]:mb-2 [&_.ProseMirror_h3]:text-lg [&_.ProseMirror_h3]:font-semibold [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-5 [&_.ProseMirror_p]:mb-2 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-5"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void handleSave()} disabled={busy}>
          {isSaving ? 'Saving…' : about ? 'Save Draft' : 'Create'}
        </Button>
        <Button variant="outline" onClick={handlePreview} disabled={busy}>
          Preview
        </Button>
        <Button
          variant="outline"
          onClick={() => void handlePublish()}
          disabled={busy || !about}
        >
          Publish
        </Button>
        <Button
          variant="outline"
          onClick={() => setDiscardOpen(true)}
          disabled={busy || !about?.hasDraft}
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
        path="/about"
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
