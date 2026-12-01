import Image from 'next/image'
import { Button } from '../ui/button'
import Link from 'next/link'

interface HeroData {
  heading: string
  subheading?: string
  ctaText?: string
  ctaLink?: string
  image?: { url: string }
}

const FALLBACK_IMAGE_URL = '/images/hero/hero-image.webp'
const FALLBACK_HEADING = 'TIMELESS ELEGANCE CRAFTED FOR YOU'
const FALLBACK_SUBHEADING =
  'Curated collections of rings, necklaces, and bracelets crafted with passion and precision.'
const FALLBACK_CTA_TEXT = 'Shop Now'
const FALLBACK_CTA_LINK = '/shop'

async function getHero(): Promise<HeroData> {
  const base = process.env.PAYLOAD_API_URL
  if (!base) return { heading: FALLBACK_HEADING, image: { url: FALLBACK_IMAGE_URL } }

  try {
    const res = await fetch(`${base}/studio-api/globals/hero?depth=1`, {
      next: { revalidate: 60 },
      cache: 'no-store',
    })
    if (!res.ok) return { heading: FALLBACK_HEADING, image: { url: FALLBACK_IMAGE_URL } }
    const data = (await res.json()) as HeroData
    return data
  } catch {
    return { heading: FALLBACK_HEADING, image: { url: FALLBACK_IMAGE_URL } }
  }
}

export default async function HeroSection() {
  const hero = await getHero()

  return (
    <section className="relative w-full">
      <div className="relative container mx-auto">
        <div className="relative h-[60vh] md:h-[80vh]">
          <Image
            src={hero.image?.url ?? FALLBACK_IMAGE_URL}
            alt="Theokallia Hero"
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
        </div>

        <div className="absolute bottom-1/4 left-30 flex flex-col items-start space-y-4">
          <h1 className="font-le-jour text-4xl text-white md:text-7xl">
            {hero.heading ?? FALLBACK_HEADING}
          </h1>

          <p className="mt-4 text-2xl text-white">
            {hero.subheading ?? FALLBACK_SUBHEADING}
          </p>

          <Button className="mt-4 px-8 py-6" asChild>
            <Link href={hero.ctaLink ?? FALLBACK_CTA_LINK}>
              {hero.ctaText ?? FALLBACK_CTA_TEXT}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
