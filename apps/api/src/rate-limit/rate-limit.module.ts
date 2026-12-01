import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Reflector } from '@nestjs/core'
import { RateLimitGuard } from './rate-limit.guard'

@Module({
  providers: [
    Reflector,
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
})
export class RateLimitModule {}