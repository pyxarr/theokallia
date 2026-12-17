'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  STOREFRONT_URL,
  usePreviewToken,
} from '@/lib/hooks/use-admin-content'
import { cn, errorMessage } from '@/lib/utils'

type Device = 'desktop' | 'tablet' | 'mobile'

const DEVICE_STYLES: Record<Device, string> = {
  desktop: 'w-full',
  tablet: 'w-full max-w-[768px]',
  mobile: 'w-full max-w-[390px]',
}

const DEVICE_ITEMS: Array<{ device: Device; label: string; icon: typeof Monitor }> = [
  { device: 'desktop', label: 'Desktop', icon: Monitor },
  { device: 'tablet', label: 'Tablet', icon: Tablet },
  { device: 'mobile', label: 'Mobile', icon: Smartphone },
]

type PreviewStatus = 'idle' | 'saving' | 'loading' | 'ready' | 'error'

interface PreviewSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Storefront route to preview, e.g. "/" or "/about". */
  path: '/' | '/about'
  /** Saves the editor's current form as a draft and resolves when done. */
  saveDraft: () => Promise<void>
  /** Bump after a successful Save Draft to refresh an open preview. */
  reloadKey: number
}

/**
 * Wide side panel that shows the real storefront in an iframe.
 * Opening it saves the current form as a draft, mints a short-lived preview
 * token, and loads the storefront with `?preview=<token>`.
 */
export default function PreviewSheet({
  open,
  onOpenChange,
  path,
  saveDraft,
  reloadKey,
}: PreviewSheetProps) {
  const { mutateAsync: requestToken } = usePreviewToken()
  const [device, setDevice] = useState<Device>('desktop')
  const [status, setStatus] = useState<PreviewStatus>('idle')
  const [src, setSrc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const wasOpen = useRef(false)
  const lastReloadKey = useRef(reloadKey)

  const loadPreview = useCallback(async () => {
    setStatus('saving')
    setError(null)
    setSrc(null)

    try {
      await saveDraft()
      setStatus('loading')
      const { token } = await requestToken()
      const base = STOREFRONT_URL.replace(/\/$/, '')
      setSrc(`${base}${path}?preview=${encodeURIComponent(token)}`)
      setStatus('ready')
    } catch (err) {
      setError(errorMessage(err, 'Could not load the preview'))
      setStatus('error')
    }
  }, [path, requestToken, saveDraft])

  // Save + load once each time the panel is opened.
  useEffect(() => {
    if (open && !wasOpen.current) {
      wasOpen.current = true
      void loadPreview()
    }

    if (!open) {
      wasOpen.current = false
    }
  }, [open, loadPreview])

  // Refresh after the editor saves a draft while the panel is open.
  useEffect(() => {
    if (lastReloadKey.current === reloadKey) return

    lastReloadKey.current = reloadKey
    if (open) void loadPreview()
  }, [reloadKey, open, loadPreview])

  const loading = status === 'saving' || status === 'loading'

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 rounded-none border-l p-0 data-[side=right]:sm:max-w-[min(1100px,90vw)]"
      >
        <SheetHeader className="border-b pr-14">
          <SheetTitle>Preview</SheetTitle>
          <SheetDescription>Unpublished changes preview</SheetDescription>
        </SheetHeader>

        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="flex items-center gap-1">
            {DEVICE_ITEMS.map(({ device: value, label, icon: Icon }) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={device === value ? 'default' : 'outline'}
                onClick={() => setDevice(value)}
                aria-pressed={device === value}
              >
                <Icon className="size-3.5" />
                {label}
              </Button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadPreview()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            {loading ? 'Loading…' : 'Reload'}
          </Button>

          {src && (
            <Link
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ExternalLink className="size-3.5" />
              Open in new tab
            </Link>
          )}
        </div>

        <div className="flex-1 overflow-auto bg-muted p-4">
          {loading && (
            <div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">
              {status === 'saving' ? 'Saving draft…' : 'Loading preview…'}
            </div>
          )}

          {status === 'error' && (
            <div className="flex min-h-[60vh] items-center justify-center px-6 text-center text-sm text-destructive">
              {error}
            </div>
          )}

          {status === 'ready' && src && (
            <iframe
              key={src}
              src={src}
              title="Storefront preview"
              className={cn(
                'mx-auto block h-[75vh] border border-border bg-white shadow-sm',
                DEVICE_STYLES[device],
              )}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
