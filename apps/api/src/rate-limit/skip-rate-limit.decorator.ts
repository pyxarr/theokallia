import { SetMetadata } from '@nestjs/common'

export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit'

/** Skips the global rate-limit guard for a handler or controller. */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true)