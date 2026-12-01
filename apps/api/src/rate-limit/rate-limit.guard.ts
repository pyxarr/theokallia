import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible'
import { redis } from '../infra/queues'
import { SKIP_RATE_LIMIT_KEY } from './skip-rate-limit.decorator'

const SKIPPED_ROUTES = ['/api/auth']
const STRICT_ROUTES = ['POST:/v1/orders', 'POST:/v1/coupons/validate']
const WEBHOOK_ROUTE = 'POST:/v1/payments/webhook'

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly defaultLimiter: RateLimiterRedis
  private readonly strictLimiter: RateLimiterRedis

  constructor(private readonly reflector: Reflector) {
    this.defaultLimiter = new RateLimiterRedis({
      storeClient: redis,
      keyPrefix: 'rl',
      points: 100,
      duration: 60,
    })

    this.strictLimiter = new RateLimiterRedis({
      storeClient: redis,
      keyPrefix: 'rl:strict',
      points: 20,
      duration: 60,
    })
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest()
    const url: string = request.path ?? ''
    const method: string = request.method ?? 'GET'

    // Skip auth routes — Better Auth handles its own limiting
    if (SKIPPED_ROUTES.some((route) => url.startsWith(route))) return true

    // Skip payment webhook — must never be blocked
    if (`${method}:${url}` === WEBHOOK_ROUTE) return true

    // Skip if handler or controller is decorated with @SkipRateLimit()
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (skip) return true

    // Resolve identifier — prefer userId over IP
    const user = request.user as { id?: string } | undefined
    const identifier =
      user?.id ??
      request.headers['x-forwarded-for']?.split(',')[0]?.trim() ??
      request.headers['x-real-ip'] ??
      request.ip ??
      'unknown'

    // Pick limiter based on route
    const isStrict = STRICT_ROUTES.includes(`${method}:${url}`)
    const limiter = isStrict ? this.strictLimiter : this.defaultLimiter

    try {
      await limiter.consume(identifier)
      return true
    } catch (error) {
      if (error instanceof RateLimiterRes) {
        const retryAfter = Math.ceil(error.msBeforeNext / 1000)
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: 'Too many requests. Please slow down.',
            retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        )
      }
      throw error
    }
  }
}