import type { CollectionConfig } from 'payload'

import { adminOnly } from '../lib/access'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Content' },
  access: {
    ...adminOnly,
    read: () => true,
  },
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    disableLocalStorage: true,
  },
  fields: [],
}