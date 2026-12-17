import React, { ViewTransition } from 'react'
import HeroSection from '@/components/homepage/hero-section'
import ShopByCategory from '@/components/homepage/shop-by-category'
import ShopPromotion from '@/components/homepage/shop-promotion'
import WhyChooseUs from '@/components/homepage/why-choose-us'
import Reviews from '@/components/homepage/reviews'
import Features from '@/components/homepage/features'
import Banner from '@/components/homepage/banner'
import NewsLetter from '@/components/homepage/news-letter'
import PreviewBanner from '@/components/homepage/preview-banner'

const page = async ({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>
}) => {
  const { preview } = await searchParams
  const previewToken = preview || undefined

  return (
    <ViewTransition>
      <div>
        {previewToken && <PreviewBanner previewToken={previewToken} />}
        <HeroSection previewToken={previewToken} />
        <ShopByCategory />
        <ShopPromotion previewToken={previewToken} />
        <WhyChooseUs />
        <Reviews />
        <Features />
        <Banner previewToken={previewToken} />
        <NewsLetter />
      </div>
    </ViewTransition>
  )
}

export default page
