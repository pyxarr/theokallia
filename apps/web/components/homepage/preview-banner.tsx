import { getContentBlocks } from '@/lib/api/content'

/**
 * Status bar for the signed preview pass. A valid token shows the amber
 * preview bar; a rejected/expired token shows a quiet notice and the page
 * keeps rendering live content.
 */
export default async function PreviewBanner({
  previewToken,
}: {
  previewToken: string
}) {
  const { preview } = await getContentBlocks({ previewToken })

  if (!preview) {
    return (
      <div className="fixed inset-x-0 top-0 z-50 bg-neutral-200 px-4 py-2 text-center text-sm font-medium text-neutral-700">
        Preview unavailable, showing live content
      </div>
    )
  }

  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-black">
      Preview — unpublished changes. Publish from the dashboard to go live.
    </div>
  )
}
