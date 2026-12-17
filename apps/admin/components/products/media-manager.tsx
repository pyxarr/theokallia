import Image from 'next/image'
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type Ref,
} from 'react'
import { X } from 'lucide-react'
import { useIsMutating } from '@tanstack/react-query'
import {
  useConfirmUpload,
  useDeleteUpload,
  useSignUpload,
} from '@/lib/hooks/use-admin-products'
import type { Asset } from '@theokallia/types'

/** A picked file held in memory until the form is submitted. */
interface StagedMedia {
  file: File
  previewUrl: string
  fileName: string
  resourceType: 'image'
  /** Set once the file has reached Cloudinary, so a create retry can reuse it. */
  publicId?: string
}

export interface MediaManagerHandle {
  /** Edit mode: uploads staged files and links them to the product. */
  uploadStagedFiles: () => Promise<void>
  /** Create mode: uploads staged files and returns their publicIds. */
  uploadStagedForCreate: () => Promise<string[]>
}

interface PendingMediaManagerProps {
  /** Existing assets on the product (edit mode). */
  assets: Asset[]
  /** Set in edit mode so confirmed uploads can link to the product. */
  productId: string | null
  /** Alt-text prefix used when confirming uploads. */
  altTextPrefix: string
  onAssetRemoved: (assetId: string) => void
  onError: (message: string) => void
  ref?: Ref<MediaManagerHandle>
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_FILE_SIZE = 10 * 1024 * 1024

/**
 * Media dropzone shared by the create and edit forms.
 * Picked files are staged locally with an object-URL preview and only uploaded
 * when the form submits; cancelling leaves no stray Cloudinary files.
 */
export default function MediaManager({
  assets,
  productId,
  altTextPrefix,
  onAssetRemoved,
  onError,
  ref,
}: PendingMediaManagerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [staged, setStaged] = useState<StagedMedia[]>([])
  const [uploaded, setUploaded] = useState<Asset[]>([])
  const stagedRef = useRef<StagedMedia[]>([])
  const { mutateAsync: signUpload } = useSignUpload()
  const { mutateAsync: confirmUpload } = useConfirmUpload()
  const { mutateAsync: deleteUpload } = useDeleteUpload()
  const isMutating = useIsMutating()

  const busy = uploading || isMutating > 0

  useEffect(() => {
    stagedRef.current = staged
  }, [staged])

  // Object URLs are only needed while a staged file is on screen.
  useEffect(() => {
    return () => {
      stagedRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  const handleFiles = (files: File[]) => {
    const valid = files.filter(
      (file) => ACCEPTED_TYPES.includes(file.type) && file.size <= MAX_FILE_SIZE,
    )
    if (valid.length !== files.length) {
      onError('Some files were skipped. Only JPEG, PNG or WebP under 10MB are allowed.')
    }
    if (valid.length === 0) return

    // Hold the raw files locally. Nothing is uploaded until the form submits,
    // so cancelling never leaves stray Cloudinary files behind.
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

  /** Signs and uploads one staged file, returning its Cloudinary publicId. */
  const uploadFile = async (item: StagedMedia) => {
    const signed = await signUpload({
      fileName: item.file.name,
      fileSize: item.file.size,
      mimeType: item.file.type,
      resourceType: item.resourceType,
    })

    const formData = new FormData()
    formData.append('file', item.file)
    formData.append('api_key', signed.apiKey)
    formData.append('timestamp', String(signed.timestamp))
    formData.append('signature', signed.signature)
    formData.append('upload_preset', signed.uploadPreset)

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/${item.resourceType}/upload`,
      { method: 'POST', body: formData },
    )
    const uploaded: { public_id?: string } = await res.json()
    if (!uploaded.public_id) {
      throw new Error(`Cloudinary upload failed for ${item.file.name}`)
    }

    return uploaded.public_id
  }

  /**
   * Edit mode submit: uploads each staged file in order and links it to the
   * product. Confirmed files leave the queue so a retry after a partial
   * failure does not upload them twice.
   */
  const uploadStagedFiles = async () => {
    if (!productId || staged.length === 0) return

    setUploading(true)
    try {
      for (const item of staged) {
        const publicId = await uploadFile(item)
        const asset = await confirmUpload({
          publicId,
          entityId: productId,
          entityType: 'Product',
          altText: `${altTextPrefix} image`,
          resourceType: item.resourceType,
        })

        setUploaded((current) => [...current, asset])
        setStaged((current) =>
          current.filter((stagedItem) => stagedItem.previewUrl !== item.previewUrl),
        )
        URL.revokeObjectURL(item.previewUrl)
      }
    } finally {
      setUploading(false)
    }
  }

  /**
   * Create mode submit: uploads staged files and returns their publicIds for
   * the product create payload. Files already uploaded by a failed attempt keep
   * their publicId, so retrying does not upload them again.
   */
  const uploadStagedForCreate = async () => {
    const publicIds: string[] = []

    setUploading(true)
    try {
      for (const item of staged) {
        if (item.publicId) {
          publicIds.push(item.publicId)
          continue
        }

        const publicId = await uploadFile(item)
        setStaged((current) =>
          current.map((stagedItem) =>
            stagedItem.previewUrl === item.previewUrl
              ? { ...stagedItem, publicId }
              : stagedItem,
          ),
        )
        publicIds.push(publicId)
      }
    } finally {
      setUploading(false)
    }

    return publicIds
  }

  useImperativeHandle(ref, () => ({
    uploadStagedFiles,
    uploadStagedForCreate,
  }))

  const handleRemoveAsset = async (assetId: string) => {
    try {
      await deleteUpload(assetId)
      onAssetRemoved(assetId)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const handleRemoveStaged = (previewUrl: string) => {
    setStaged((current) =>
      current.filter((item) => item.previewUrl !== previewUrl),
    )
    URL.revokeObjectURL(previewUrl)
  }

  // Confirmed uploads render immediately; skip duplicates once the product
  // query refreshes and the same asset arrives through the assets prop.
  const displayAssets = [
    ...assets,
    ...uploaded.filter(
      (asset) => !assets.some((existing) => existing.id === asset.id),
    ),
  ]

  return (
    <div className="flex flex-col gap-4">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload product images"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
        }}
        onDragOver={(event: DragEvent<HTMLDivElement>) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: DragEvent<HTMLDivElement>) => {
          event.preventDefault()
          setDragging(false)
          const files = Array.from(event.dataTransfer.files ?? [])
          if (files.length) void handleFiles(files)
        }}
        className={
          'flex flex-col items-center justify-center border border-dashed px-6 py-10 text-center transition-colors' +
          (dragging
            ? ' cursor-pointer border-black bg-accent'
            : ' cursor-pointer border-gray-300 bg-muted hover:border-black') +
          (busy ? ' pointer-events-none opacity-50' : '')
        }
      >
        <p className="text-sm font-medium">
          {uploading ? 'Uploading…' : 'Drag images here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">JPEG, PNG or WebP — max 10MB each</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        multiple
        className="hidden"
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          if (event.target.files?.length) {
            void handleFiles(Array.from(event.target.files))
            event.target.value = ''
          }
        }}
      />

      {(displayAssets.length > 0 || staged.length > 0) && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {displayAssets.map((asset) => (
            <div key={asset.id} className="relative aspect-square overflow-hidden bg-muted">
              <Image
                src={asset.publicId}
                alt={asset.altText ?? altTextPrefix}
                fill
                sizes='(max-width: 768px) 50vw, 25vw'
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => void handleRemoveAsset(asset.id)}
                aria-label={`Remove ${asset.publicId}`}
                className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
              >
                <X size={14} />
              </button>
            </div>
          ))}
          {staged.map((item) => (
            <div key={item.previewUrl} className="relative aspect-square overflow-hidden bg-muted">
              <Image
                src={item.previewUrl}
                alt={item.fileName}
                fill
                unoptimized
                sizes='(max-width: 768px) 50vw, 25vw'
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemoveStaged(item.previewUrl)}
                aria-label={`Remove ${item.fileName}`}
                className="absolute top-2 right-2 flex size-7 items-center justify-center bg-black/70 text-white transition-colors hover:bg-black"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}