import DOMPurify from 'isomorphic-dompurify'
import Image from 'next/image'
import Link from 'next/link'
import React, { ViewTransition } from 'react'
import type { ContentBlock } from '@theokallia/types'
import Features from '@/components/homepage/features'
import PreviewBanner from '@/components/homepage/preview-banner'
import { Button } from '@/components/ui/button'
import { getContentBlocks } from '@/lib/api/content'

/**
 * Typography for the CMS body HTML. The editor stores plain TipTap output
 * (p, h2, h3, lists, strong/em), so style those tags directly instead of
 * pulling in a prose plugin. Everything stays square, matching the site.
 */
const BODY_STYLES = [
  'font-cormorant-garamond text-2xl/8 font-light text-black',
  '[&_p]:mb-6',
  '[&_h2]:mb-4 [&_h2]:font-le-jour [&_h2]:text-3xl [&_h2]:tracking-wide [&_h2]:uppercase',
  '[&_h3]:mb-3 [&_h3]:font-cormorant-garamond [&_h3]:text-2xl [&_h3]:font-medium',
  '[&_ul]:mb-6 [&_ul]:list-disc [&_ul]:pl-6',
  '[&_ol]:mb-6 [&_ol]:list-decimal [&_ol]:pl-6',
  '[&_li]:mb-2',
  '[&_a]:underline',
  '[&_strong]:font-semibold',
  '[&_p:last-child]:mb-0 [&_ul:last-child]:mb-0 [&_ol:last-child]:mb-0',
].join(' ')

function AboutCopy({ block, withImage }: { block: ContentBlock; withImage: boolean }) {
  const body = DOMPurify.sanitize(block.body ?? '')

  return (
    <div
      className={
        withImage
          ? 'mt-4 flex max-w-2xl flex-col space-y-6'
          : 'mx-auto flex max-w-3xl flex-col space-y-6 text-center'
      }
    >
      {block.title && (
        <h1 className="font-le-jour text-6xl tracking-tight uppercase">
          {block.title}
        </h1>
      )}
      <div className={BODY_STYLES} dangerouslySetInnerHTML={{ __html: body }} />
    </div>
  )
}

function AboutSection({ block }: { block: ContentBlock }) {
  const image = block.assets.find((asset) => asset.resourceType === 'image')
  const withImage = block.layoutType === 'text-with-image' && Boolean(image)

  return (
    <div
      className={`flex items-center gap-16 bg-neutral-25 px-30 py-20 ${
        withImage ? '' : 'justify-center'
      }`}
    >
      {withImage && image && (
        <div className="w-[380px] shrink-0">
          <Image
            src={image.publicId}
            alt={image.altText ?? 'About Theokallia'}
            width={380}
            height={480}
            className="h-full w-full object-cover"
            style={{ width: 'auto', height: 'auto' }}
          />
        </div>
      )}

      <AboutCopy block={block} withImage={withImage} />
    </div>
  )
}

/** The original page, kept verbatim for when no about block is available. */
function FallbackAbout() {
  return (
    <div className="flex items-center gap-16 bg-neutral-25 px-30 py-20">
      <div className="w-[380px] shrink-0">
        <Image
          src="/images/necklace-3.webp"
          alt="About Theokallia"
          width={380}
          height={480}
          className="h-full w-full object-cover"
          style={{ width: 'auto', height: 'auto' }}
        />
      </div>

      <div className="mt-4 flex max-w-2xl flex-col space-y-10">
        <h1 className="font-le-jour text-6xl tracking-tight uppercase">
          About Us
        </h1>
        <p className="font-cormorant-garamond text-2xl/8 font-light text-black">
          At Theokallia, we believe jewelry is more than an accessory &apos; it&apos;s a
          reflection of identity, elegance, and timeless beauty. Every piece
          is thoughtfully designed to elevate your everyday style while
          celebrating life&apos;s most meaningful moments.
        </p>

        <div>
          <Button
            asChild
            className="px-6 py-4 tracking-wide transition-colors"
          >
            <Link href="/shop">Shop</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

const page = async ({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>
}) => {
  // Reading searchParams opts this page into dynamic rendering, and the
  // content client fetches with `cache: 'no-store'`, so preview data is never
  // stored between requests.
  const { preview } = await searchParams
  const previewToken = preview || undefined

  const { blocks } = await getContentBlocks({ type: 'about', previewToken })
  const block = blocks[0]

  return (
    <ViewTransition>
      <div className="w-full">
        {previewToken && <PreviewBanner previewToken={previewToken} />}

        {block ? <AboutSection block={block} /> : <FallbackAbout />}

        <div className="flex flex-col items-center justify-center pt-10">
          <h2 className="font-cormorant-garamond text-2xl font-light tracking-wide">
            Why choose us
          </h2>
          <Features />
        </div>
      </div>
    </ViewTransition>
  )
}

export default page
