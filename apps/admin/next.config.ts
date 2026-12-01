import type { NextConfig } from 'next'
import { withPayload } from '@payloadcms/next/withPayload'

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    loader: 'custom',
    loaderFile: './lib/cloudinary-loader.ts',
  },
  experimental: {
    agentUpgrade: 'security',
  },
}

export default withPayload(nextConfig)
