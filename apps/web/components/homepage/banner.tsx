import Image from 'next/image'
import Link from 'next/link'
import type { ContentBlock } from '@theokallia/types'
import { getContentBlocks } from '@/lib/api/content'
import { getCloudinaryVideoUrl } from '@/lib/cloudinary-loader'
import { Button } from '../ui/button'

const TEXT_POSITIONS: Record<string, string> = {
  'bottom-left': 'items-end justify-start text-left',
  'bottom-center': 'items-end justify-center text-center',
  center: 'items-center justify-center text-center',
  'bottom-right': 'items-end justify-end text-right',
}

function BannerCopy({ block }: { block: ContentBlock }) {
  return (
    <div className="max-w-4xl space-y-5">
      {block.title && (
        <h1 className="font-le-jour text-6xl leading-none font-medium tracking-widest text-white uppercase md:text-8xl lg:text-[10rem]">
          {block.title}
        </h1>
      )}
      {block.subtitle && (
        <p className="font-cormorant-garamond text-xl tracking-widest text-white md:text-2xl">
          {block.subtitle}
        </p>
      )}
      {block.ctaText && (
        <Button
          className="border border-white bg-primary/10 px-10 py-6 text-lg tracking-widest text-white"
          asChild
        >
          <Link href={block.ctaLink || '/shop'}>{block.ctaText}</Link>
        </Button>
      )}
    </div>
  )
}

function BannerMedia({ block }: { block: ContentBlock }) {
  const images = block.assets.filter((asset) => asset.resourceType !== 'video')
  const video = block.assets.find((asset) => asset.resourceType === 'video')

  if (block.layoutType === 'video' && video) {
    return (
      <>
        {images[0] && (
          <div className="absolute inset-0 md:hidden">
            <Image
              src={images[0].publicId}
              alt={images[0].altText ?? ''}
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          </div>
        )}
        <video
          className="absolute inset-0 hidden h-full w-full object-cover md:block"
          src={getCloudinaryVideoUrl(video.publicId)}
          autoPlay
          muted
          loop
          playsInline
        />
      </>
    )
  }

  if (images[0]) {
    return (
      <Image
        src={images[0].publicId}
        alt={images[0].altText ?? ''}
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
    )
  }

  return null
}

function hasBannerMedia(block: ContentBlock) {
  if (block.layoutType === 'video') {
    return block.assets.some((asset) => asset.resourceType === 'video')
  }
  return block.assets.some((asset) => asset.resourceType !== 'video')
}

function FallbackBanner() {
  return (
    <section className="relative container mx-auto my-10 h-screen w-full overflow-hidden">
      <Image
        src="/images/banner-image.webp"
        alt="Banner"
        fill
        priority
        className="object-cover"
      />

      {/* Overlay */}
      <div className="absolute inset-0 bg-black/10" />

      {/* Content */}
      <div className="absolute top-5/8 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-6">
        <div className="relative flex items-end">
          <Image
            src="/icons/crown-2.svg"
            alt="crown"
            width={60}
            height={60}
            style={{ width: 'auto', height: 'auto' }}
            className="absolute bottom-36 -left-16"
          />
          <h1 className="font-le-jour text-[10rem] leading-none font-medium tracking-widest text-white uppercase">
            THEOKALLIA
          </h1>
        </div>

        <Button className="border border-white bg-primary/10 px-10 py-6 text-lg tracking-widest text-white">
          Shop Now
        </Button>

        <div className="mt-6 flex items-center gap-6 text-gray-50">
          <span className="font-cormorant-garamond text-2xl tracking-widest">
            Beauty
          </span>
          <div className="h-px w-20 bg-gray-50" />
          <span className="font-le-jour text-6xl text-yellow-500">2026</span>
          <div className="h-px w-20 bg-gray-50" />
          <span className="font-cormorant-garamond text-2xl tracking-widest">
            Elegance
          </span>
        </div>

        <p className="font-cormorant-garamond text-xl tracking-widest text-yellow-500">
          Jewelry store
        </p>
      </div>
    </section>
  )
}

export default async function Banner({
  previewToken,
}: {
  previewToken?: string
}) {
  const { blocks } = await getContentBlocks({ type: 'banner', previewToken })
  const first = blocks[0]

  // Render every active banner the same way the rest of the page renders
  // sections: fall back to the hardcoded banner when there is nothing to show.
  if (!first) return <FallbackBanner />

  return (
    <>
      {blocks.map((block) => {
        if (!hasBannerMedia(block)) return <FallbackBanner key={block.id} />

        const position =
          TEXT_POSITIONS[block.textPosition ?? ''] ?? TEXT_POSITIONS['center']

        return (
          <section
            key={block.id}
            className="relative container mx-auto my-10 h-screen w-full overflow-hidden"
          >
            <BannerMedia block={block} />
            <div className="absolute inset-0 bg-black/10" />
            <div className={`absolute inset-0 z-10 flex px-6 ${position}`}>
              <BannerCopy block={block} />
            </div>
          </section>
        )
      })}
    </>
  )
}
