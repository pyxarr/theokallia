import 'dotenv/config'

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { v2 as cloudinary } from 'cloudinary'

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
})

const prisma = new PrismaClient({ adapter })

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

// This file lives in apps/api, so two levels up is the repo root.
const repoRoot = resolve(__dirname, '..', '..')

interface SeedImage {
  /** Path relative to the repo root. */
  path: string
  /** Public id inside the 'theokallia/content' Cloudinary folder. */
  publicId: string
  altText: string
}

interface SeedBlock {
  section: string
  data: {
    section: string
    type: 'hero' | 'banner' | 'promotion' | 'about'
    title?: string
    subtitle?: string
    ctaText?: string
    ctaLink?: string
    layoutType: string
    textPosition?: string
    body?: string
    active: boolean
    sortOrder: number
  }
  images: SeedImage[]
}

const blocks: SeedBlock[] = [
  {
    section: 'hero',
    data: {
      section: 'hero',
      type: 'hero',
      title: 'TIMELESS ELEGANCE CRAFTED FOR YOU',
      subtitle:
        'Curated collections of rings, necklaces, and bracelets crafted with passion and precision.',
      ctaText: 'Shop Now',
      ctaLink: '/shop',
      layoutType: 'single',
      textPosition: 'bottom-left',
      active: true,
      sortOrder: 0,
    },
    images: [
      {
        path: 'apps/web/public/images/hero/hero-image.webp',
        publicId: 'hero-image',
        altText: 'Theokallia hero',
      },
    ],
  },
  {
    section: 'banner-home',
    data: {
      section: 'banner-home',
      type: 'banner',
      title: 'THEOKALLIA',
      subtitle: 'Jewelry store',
      ctaText: 'Shop Now',
      ctaLink: '/shop',
      layoutType: 'full-image',
      textPosition: 'center',
      active: true,
      sortOrder: 0,
    },
    images: [
      {
        path: 'apps/web/public/images/banner-image.webp',
        publicId: 'banner-image',
        altText: 'Theokallia banner',
      },
    ],
  },
  {
    section: 'promotion-home',
    data: {
      section: 'promotion-home',
      type: 'promotion',
      title: 'ENJOY 10% OFF',
      subtitle: 'On all orders above ₦20,000',
      ctaText: 'Shop Now',
      ctaLink: '/shop',
      layoutType: 'three-grid',
      active: true,
      sortOrder: 0,
    },
    images: [
      {
        path: 'apps/web/public/images/promotion/promotion-1.webp',
        publicId: 'promotion-1',
        altText: 'Gold bracelet',
      },
      {
        path: 'apps/web/public/images/promotion/promotion-2.webp',
        publicId: 'promotion-2',
        altText: 'Silver bow necklace',
      },
      {
        path: 'apps/web/public/images/promotion/promotion-3.webp',
        publicId: 'promotion-3',
        altText: 'Gold leaf ring',
      },
    ],
  },
  {
    section: 'about',
    data: {
      section: 'about',
      type: 'about',
      title: 'About Us',
      layoutType: 'text-with-image',
      body: `<p>At Theokallia, we believe jewelry is more than an accessory ' it's a reflection of identity, elegance, and timeless beauty. Every piece is thoughtfully designed to elevate your everyday style while celebrating life's most meaningful moments.</p>`,
      active: true,
      sortOrder: 0,
    },
    images: [
      {
        path: 'apps/web/public/images/necklace-3.webp',
        publicId: 'necklace-3',
        altText: 'About Theokallia',
      },
    ],
  },
]

async function uploadImage(image: SeedImage) {
  const filePath = resolve(repoRoot, image.path)
  if (!existsSync(filePath)) {
    throw new Error(`Missing source image: ${filePath}`)
  }

  const uploaded = await cloudinary.uploader.upload(filePath, {
    folder: 'theokallia/content',
    public_id: image.publicId,
    resource_type: 'image',
    overwrite: true,
  })

  return uploaded.public_id
}

async function main() {
  console.log('\n🚀 Seeding content blocks...')

  for (const block of blocks) {
    const existing = await prisma.contentBlock.findFirst({
      where: { section: block.section },
    })

    if (existing) {
      // Blocks seeded before draft-first creation have no publishedAt, so the
      // public feed now hides them. Re-running this seed backfills the date.
      if (!existing.publishedAt) {
        await prisma.contentBlock.update({
          where: { id: existing.id },
          data: { publishedAt: existing.createdAt },
        })
        console.log(`✅ Backfilled publishedAt: ${block.section}`)
        continue
      }

      console.log(`⏭️  Skipped (already exists): ${block.section}`)
      continue
    }

    // Upload first so a Cloudinary failure leaves no half-built block behind.
    const uploads: Array<{ publicId: string; altText: string }> = []
    for (const image of block.images) {
      const publicId = await uploadImage(image)
      uploads.push({ publicId, altText: image.altText })
    }

    const created = await prisma.contentBlock.create({
      data: { ...block.data, publishedAt: new Date() },
    })

    await prisma.asset.createMany({
      data: uploads.map((upload, index) => ({
        publicId: upload.publicId,
        altText: upload.altText,
        sortOrder: index,
        resourceType: 'image',
        entityType: 'ContentBlock',
        entityId: created.id,
      })),
    })

    console.log(`✅ ${block.data.type}: ${block.section}`)
  }

  console.log('\n✨ Content seeding complete!')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
