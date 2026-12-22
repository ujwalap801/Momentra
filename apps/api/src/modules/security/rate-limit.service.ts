import {
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { readRedisUrl } from '@momentra/config';

export const LIMITS = {
  chat: { count: 10, seconds: 60 },
  voice: { count: 10, seconds: 3600 },
  reminder: { count: 30, seconds: 3600 },
  calendar: { count: 20, seconds: 3600 },
} as const;
export type LimitKind = keyof typeof LIMITS;

const INCREMENT_WITH_EXPIRY = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private client?: Redis;

  async consume(userId: string, kind: LimitKind) {
    const { count, seconds } = LIMITS[kind];
    try {
      this.client ??= new Redis(readRedisUrl(process.env), {
        maxRetriesPerRequest: 1,
        connectTimeout: 1500,
        lazyConnect: true,
      });
      const result = await this.client.eval(
        INCREMENT_WITH_EXPIRY,
        1,
        `momentra:rate:${kind}:${userId}`,
        seconds,
      );
      if (typeof result !== 'number') throw new Error('Invalid rate counter');
      if (result > count)
        throw new HttpException(
          'Please wait before trying again',
          HttpStatus.TOO_MANY_REQUESTS,
        );
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() === HttpStatus.TOO_MANY_REQUESTS
      )
        throw error;
      throw new ServiceUnavailableException('Action rate limit is unavailable');
    }
  }

  async onModuleDestroy() {
    await this.client?.quit().catch(() => this.client?.disconnect());
  }
}
