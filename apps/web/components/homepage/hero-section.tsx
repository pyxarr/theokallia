import Image from 'next/image'
import Link from 'next/link'
import type { ContentBlock } from '@theokallia/types'
import { getContentBlocks } from '@/lib/api/content'
import { getCloudinaryVideoUrl } from '@/lib/cloudinary-loader'
import { Button } from '../ui/button'
import HeroCarousel from './hero-carousel'

const TEXT_POSITIONS: Record<string, string> = {
  'bottom-left': 'items-end justify-start text-left',
  'bottom-center': 'items-end justify-center text-center',
  center: 'items-center justify-center text-center',
  'bottom-right': 'items-end justify-end text-right',
}

function HeroCopy({ block }: { block: ContentBlock }) {
  return (
    <div className="max-w-2xl space-y-4">
      {block.title && (
        <h1 className="font-le-jour text-4xl text-white md:text-7xl">
          {block.title}
        </h1>
      )}
      {block.subtitle && (
        <p className="text-xl text-white md:text-2xl">{block.subtitle}</p>
      )}
      {block.ctaText && (
        <Button className="mt-4 px-8 py-6" asChild>
          <Link href={block.ctaLink || '/shop'}>{block.ctaText}</Link>
        </Button>
      )}
    </div>
  )
}

function HeroMedia({ block }: { block: ContentBlock }) {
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

  if (block.layoutType === 'carousel' && images.length > 1) {
    return <HeroCarousel images={images} />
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

function hasHeroMedia(block: ContentBlock) {
  const images = block.assets.filter((asset) => asset.resourceType !== 'video')
  if (block.layoutType === 'video') {
    return block.assets.some((asset) => asset.resourceType === 'video')
  }
  return images.length > 0
}

function FallbackHero() {
  return (
    <section className="relative w-full">
      <div className="relative container mx-auto">
        <div className="relative h-[60vh] md:h-[80vh]">
          <Image
            src="/images/hero/hero-image.webp"
            alt="Theokallia Hero"
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
        </div>
        <div className="absolute bottom-1/4 left-30 flex flex-col items-start space-y-4">
          <h1 className="font-le-jour text-4xl text-white md:text-7xl">
            TIMELESS ELEGANCE CRAFTED FOR YOU
          </h1>
          <p className="mt-4 text-2xl text-white">
            Curated collections of rings, necklaces, and bracelets crafted with
            passion and precision.
          </p>
          <Button className="mt-4 px-8 py-6" asChild>
            <Link href="/shop">Shop Now</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

export default async function HeroSection({
  previewToken,
}: {
  previewToken?: string
}) {
  const { blocks } = await getContentBlocks({ type: 'hero', previewToken })
  const block = blocks[0]

  // Keep the current hardcoded hero whenever the API is down, returns no
  // active block, or the block has no media to show.
  if (!block || !hasHeroMedia(block)) return <FallbackHero />

  const position =
    TEXT_POSITIONS[block.textPosition ?? ''] ?? TEXT_POSITIONS['bottom-left']

  return (
    <section className="relative w-full">
      <div className="relative container mx-auto">
        <div className="relative h-[60vh] md:h-[80vh]">
          <HeroMedia block={block} />

          <div className="absolute inset-0 bg-black/20" />

          <div
            className={`absolute inset-0 z-10 flex px-6 pb-16 md:px-12 ${position}`}
          >
            <HeroCopy block={block} />
          </div>
        </div>
      </div>
    </section>
  )
}
