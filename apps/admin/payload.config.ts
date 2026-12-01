import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig } from 'payload'
import { payloadCloudinaryPlugin } from '@jhb.software/payload-cloudinary-plugin'

import { Banners } from './collections/banners'
import { Media } from './collections/media'
import { Promotions } from './collections/promotions'
import { Users } from './collections/users'
import { About } from './globals/about'
import { Hero } from './globals/hero'

const payloadSecret = process.env.PAYLOAD_SECRET
const payloadDatabaseUrl = process.env.PAYLOAD_DATABASE_URL

if (!payloadSecret) {
  throw new Error('PAYLOAD_SECRET is not set')
}
if (!payloadDatabaseUrl) {
  throw new Error('PAYLOAD_DATABASE_URL is not set')
}

// Cloudinary storage config
const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME
const cloudinaryApiKey = process.env.CLOUDINARY_API_KEY
const cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET

if (!cloudinaryCloudName) {
  throw new Error('CLOUDINARY_CLOUD_NAME is not set')
}
if (!cloudinaryApiKey) {
  throw new Error('CLOUDINARY_API_KEY is not set')
}
if (!cloudinaryApiSecret) {
  throw new Error('CLOUDINARY_API_SECRET is not set')
}

// eslint-disable-next-line @typescript-eslint/naming-convention
const __filename = fileURLToPath(import.meta.url)
// eslint-disable-next-line @typescript-eslint/naming-convention
const __dirname = dirname(__filename)

export default buildConfig({
  admin: {
    user: 'users',
    importMap: {
      baseDir: resolve(__dirname, 'app/studio'),
      importMapFile: resolve(__dirname, 'app/studio/importMap.js'),
    },
  },
  // /studio-api keeps Payload's REST off the dashboard's existing /api proxy.
  routes: {
    admin: '/studio',
    api: '/studio-api',
  },
  collections: [Users, Banners, Promotions, Media],
  globals: [Hero, About],
  editor: lexicalEditor(),
  secret: payloadSecret,
  typescript: {
    outputFile: resolve(__dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: payloadDatabaseUrl,
    },
  }),
  plugins: [
    payloadCloudinaryPlugin({
      cloudName: cloudinaryCloudName,
      credentials: {
        apiKey: cloudinaryApiKey,
        apiSecret: cloudinaryApiSecret,
      },
      collections: {
        media: true,
      },
      folder: 'theokallia/content',
      useFilename: true,
    }),
  ],
})
