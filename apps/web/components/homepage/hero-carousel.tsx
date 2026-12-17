'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import type { ContentAsset } from '@theokallia/types'

const INTERVAL_MS = 6000

export default function HeroCarousel({ images }: { images: ContentAsset[] }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (images.length < 2) return
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % images.length),
      INTERVAL_MS,
    )
    return () => clearInterval(timer)
  }, [images.length])

  return (
    <div className="absolute inset-0">
      {images.map((image, i) => (
        <Image
          key={image.id}
          src={image.publicId}
          alt={image.altText ?? ''}
          fill
          priority={i === 0}
          sizes="100vw"
          className={`object-cover transition-opacity duration-700 ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}

      {images.length > 1 && (
        <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2">
          {images.map((image, i) => (
            <button
              key={image.id}
              type="button"
              aria-label={`Show image ${i + 1}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className={`h-2 w-2 rounded-full transition-colors ${
                i === index ? 'bg-white' : 'bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
