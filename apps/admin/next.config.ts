import type { NextConfig } from 'next'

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

export default nextConfig
