'use client'

import Link from 'next/link'
import { FileText, ImageIcon, Megaphone, Tag, type LucideIcon } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ContentSection {
  title: string
  description: string
  href: string
  icon: LucideIcon
}

const sections: ContentSection[] = [
  {
    title: 'Hero',
    description: 'Control the homepage hero heading, imagery, and call to action.',
    href: '/content/hero',
    icon: ImageIcon,
  },
  {
    title: 'Banners',
    description: 'Manage full-width banners and their call-to-action links.',
    href: '/content/banners',
    icon: Megaphone,
  },
  {
    title: 'Promotions',
    description: 'Curate the promotional grid shown on the storefront.',
    href: '/content/promotions',
    icon: Tag,
  },
  {
    title: 'About',
    description: 'Edit the About section copy, layout, and imagery.',
    href: '/content/about',
    icon: FileText,
  },
]

export default function ContentPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-le-jour text-3xl tracking-wide uppercase">
          Content
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your homepage sections
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sections.map((section) => (
          <Card key={section.href}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{section.title}</CardTitle>
              <section.icon className="size-5 text-[#7E22CE]" />
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              <CardDescription>{section.description}</CardDescription>
              <Link
                href={section.href}
                className={cn(
                  buttonVariants(),
                  'w-full bg-[#7E22CE] text-white hover:bg-[#6B21A8]',
                )}
              >
                Edit Section
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
