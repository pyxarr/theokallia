import type { CollectionConfig } from 'payload'
import type { UploadApiResponse } from 'cloudinary'

import { adminOnly } from '../lib/access'

const cloudinary = (await import('../lib/cloudinary')).default

const streamUpload = (buffer: Buffer) =>
  new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'home/theokallia/content', resource_type: 'image' },
      (error, result) => {
        if (error || !result) return reject(error)
        resolve(result)
      },
    )
    stream.end(buffer)
  })

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Content' },
  access: {
    ...adminOnly,
    read: () => true,
  },
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  },
  fields: [
    {
      name: 'url',
      type: 'text',
      admin: { readOnly: true },
    },
    {
      name: 'cloudinaryPublicId',
      type: 'text',
      admin: { readOnly: true, hidden: true },
    },
  ],
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        if (!req.file) return doc

        const result = await streamUpload(req.file.data)

        await req.payload.update({
          collection: 'media',
          id: doc.id,
          data: {
            url: result.secure_url,
            cloudinaryPublicId: result.public_id,
          },
        })

        return doc
      },
    ],
  },
}
