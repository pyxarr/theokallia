import type { CollectionConfig } from 'payload'

import { adminOnly } from '../lib/access'

export const Banners: CollectionConfig = {
  slug: 'banners',
  admin: { group: 'Content' },
  access: {
    ...adminOnly,
    read: () => true,
  },

  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'subtitle', type: 'text' },
    { name: 'ctaText', type: 'text' },
    { name: 'ctaLink', type: 'text' },
    { name: 'active', type: 'checkbox', defaultValue: true },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { description: 'Controls display order on the storefront. Lower numbers appear first.' } },
    { name: 'image', type: 'upload', relationTo: 'media', required: false },
  ],
}
