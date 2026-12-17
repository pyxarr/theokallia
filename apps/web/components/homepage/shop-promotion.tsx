import Image from 'next/image'
import Link from 'next/link'
import type { ContentBlock } from '@theokallia/types'
import { getContentBlocks } from '@/lib/api/content'
import { Button } from '../ui/button'

function PromotionCopy({ block }: { block: ContentBlock }) {
  return (
    <div className="px-6 text-center font-cormorant-garamond">
      {block.title && (
        <h2 className="mb-4 font-le-jour text-4xl leading-tight font-thin tracking-widest text-white uppercase md:text-5xl">
          {block.title}
        </h2>
      )}
      {block.subtitle && (
        <p className="mb-2 text-2xl font-light tracking-wide text-white md:text-3xl">
          {block.subtitle}
        </p>
      )}
      {block.ctaText && (
        <div className="mt-2 flex justify-center">
          <Button
            className="px-10 py-6 text-lg font-semibold tracking-widest text-white transition-colors"
            asChild
          >
            <Link href={block.ctaLink || '/shop'}>{block.ctaText}</Link>
          </Button>
        </div>
      )}
    </div>
  )
}

function PromotionSection({ block }: { block: ContentBlock }) {
  const images = block.assets.filter((asset) => asset.resourceType !== 'video')
  const [first, second, third] = images

  if (!first) return null

  if (block.layoutType === 'single-wide') {
    return (
      <section className="relative my-20 h-[70vh] w-full overflow-hidden">
        <Image
          src={first.publicId}
          alt={first.altText ?? ''}
          fill
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-black/25" />
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <PromotionCopy block={block} />
        </div>
      </section>
    )
  }

  if (block.layoutType === 'carousel') {
    return (
      <section className="my-20 w-full overflow-hidden">
        <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto">
          {images.map((image, index) => (
            <div
              key={image.id}
              className="relative h-[620px] w-[400px] shrink-0 snap-center overflow-hidden"
            >
              <Image
                src={image.publicId}
                alt={image.altText ?? ''}
                fill
                sizes="400px"
                loading="eager"
                className="object-cover object-center"
              />
              {index === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/20">
                  <PromotionCopy block={block} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    )
  }

  // three-grid
  if (!second || !third) return null

  return (
    <section className="my-20 w-full overflow-hidden">
      <div className="mx-4 flex flex-col items-center justify-center gap-1.5 lg:mx-20 lg:flex-row">
        <div className="relative h-[420px] w-full overflow-hidden lg:h-[620px] lg:w-[400px]">
          <Image
            src={first.publicId}
            alt={first.altText ?? ''}
            fill
            sizes="(min-width: 1024px) 400px, 100vw"
            loading="eager"
            className="object-cover object-center"
          />
        </div>

        <div className="relative z-10 h-[520px] w-full shrink-0 overflow-hidden lg:h-[700px] lg:w-[500px]">
          <Image
            src={second.publicId}
            alt={second.altText ?? ''}
            fill
            sizes="(min-width: 1024px) 500px, 100vw"
            loading="eager"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-black/20" />

          <div className="absolute top-8 left-2 z-10 h-20 w-60">
            <Image
              src="/logo-light.webp"
              alt="Theokallia Logo"
              fill
              sizes="240px"
              loading="eager"
              className="object-contain"
            />
          </div>

          <div className="absolute right-0 bottom-28 left-0 z-10">
            <PromotionCopy block={block} />
          </div>
        </div>

        <div className="relative h-[420px] w-full overflow-hidden lg:h-[620px] lg:w-[400px]">
          <Image
            src={third.publicId}
            alt={third.altText ?? ''}
            fill
            sizes="(min-width: 1024px) 400px, 100vw"
            loading="eager"
            className="object-cover object-center"
          />
        </div>
      </div>
    </section>
  )
}

function hasPromotionMedia(block: ContentBlock) {
  const images = block.assets.filter((asset) => asset.resourceType !== 'video')
  if (block.layoutType === 'three-grid') return images.length >= 3
  return images.length >= 1
}

function FallbackPromotion() {
  return (
    <section className="my-20 w-full overflow-hidden">
      <div className="mx-20 flex items-center justify-center gap-1.5">
        <div className="relative h-[620px] w-[400px] overflow-hidden">
          <Image
            src="/images/promotion/promotion-1.webp"
            alt="Gold bracelet"
            fill
            sizes="400px"
            loading="eager"
            className="object-cover object-center"
          />
        </div>

        <div className="relative z-10 h-[700px] w-[500px] shrink-0 overflow-hidden">
          <Image
            src="/images/promotion/promotion-2.webp"
            alt="Silver bow necklace"
            fill
            sizes="500px"
            loading="eager"
            className="object-cover object-center"
          />

          {/* Logo */}
          <div className="absolute top-8 left-2 z-10 h-20 w-60">
            <Image
              src="/logo-light.webp"
              alt="Theokallia Logo"
              fill
              sizes="240px"
              loading="eager"
              className="object-contain"
            />
          </div>

          {/* Promo Text */}
          <div className="absolute right-0 bottom-28 left-0 px-6 text-center font-cormorant-garamond">
            <h2 className="mb-4 font-le-jour text-5xl leading-tight font-thin tracking-widest text-white uppercase">
              ENJOY
              <br />
              10% OFF
            </h2>
            <p className="mb-2 text-3xl font-light tracking-wide text-white">
              On all orders above ₦20,000
            </p>
            <p className="mb-6 text-sm tracking-wider text-white/70">
              Only Available from March 6th - March 20th
            </p>
            <div className="mt-2 flex justify-center">
              <Button className="px-10 py-6 text-lg font-semibold tracking-widest text-white transition-colors">
                Shop Now
              </Button>
            </div>
          </div>
        </div>

        {/* Right Panel — Ring */}
        <div className="relative h-[620px] w-[400px] overflow-hidden">
          <Image
            src="/images/promotion/promotion-3.webp"
            alt="Gold leaf ring"
            fill
            sizes="400px"
            loading="eager"
            className="object-cover object-center"
          />
        </div>
      </div>
    </section>
  )
}

export default async function ShopPromotion({
  previewToken,
}: {
  previewToken?: string
}) {
  const { blocks } = await getContentBlocks({ type: 'promotion', previewToken })
  const promotions = blocks.filter(hasPromotionMedia)

  if (promotions.length === 0) return <FallbackPromotion />

  return (
    <>
      {promotions.map((block) => (
        <PromotionSection key={block.id} block={block} />
      ))}
    </>
  )
}
