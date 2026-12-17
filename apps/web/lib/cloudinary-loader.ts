const BASE_URL = process.env.NEXT_PUBLIC_CLOUDINARY_BASE_URL

interface CloudinaryLoaderProps {
  src: string
  width: number
  quality?: number
}

/**
 * Custom next/image loader for Cloudinary.
 * Transforms a Cloudinary publicId into a fully qualified URL with
 * automatic format selection (f_auto) and quality optimisation (q_auto)
 * for responsive, optimised image delivery.
 *
 * Local paths (starting with /) are returned as-is with width param
 * so Next.js can optimize them natively.
 *
 * Usage — set globally in next.config.js via loaderFile:
 *   images: { loader: 'custom', loaderFile: './lib/cloudinary-loader.ts' }
 */
const cloudinaryLoader = ({ src, width, quality }: CloudinaryLoaderProps): string => {
  if (src.startsWith('/')) {
    // Local static files — return as-is with width for Next.js native optimization
    return `${src}?w=${width}`
  }
  // If src is already a full Cloudinary URL, extract the publicId from it
  // Format: https://res.cloudinary.com/<cloud>/image/upload/v123456/publicId
  // or: https://res.cloudinary.com/<cloud>/image/upload/publicId
  let publicId = src
  if (src.startsWith('https://res.cloudinary.com/')) {
    const uploadIndex = src.indexOf('/image/upload/')
    if (uploadIndex !== -1) {
      // Extract everything after /image/upload/
      let afterUpload = src.slice(uploadIndex + '/image/upload/'.length)
      // Strip version prefix (v123456/) if present
      if (afterUpload.startsWith('v') && afterUpload.includes('/')) {
        afterUpload = afterUpload.slice(afterUpload.indexOf('/') + 1)
      }
      publicId = afterUpload
    }
  }
  if (!BASE_URL) return src
  const params = [`w_${width}`, 'f_auto', 'q_auto']
  if (quality) params.push(`q_${quality}`)
  return `${BASE_URL}/${params.join(',')}/${publicId}`
}

export default cloudinaryLoader

/**
 * Builds a Cloudinary video URL from an asset publicId.
 * Image assets use the configured image base; videos need `/video/upload`.
 */
export const getCloudinaryVideoUrl = (publicId: string): string => {
  if (publicId.startsWith('http')) return publicId
  if (!BASE_URL) return publicId
  const videoBase = BASE_URL.replace('/image/upload', '/video/upload')
  return `${videoBase}/f_auto,q_auto/${publicId}`
}
