import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/auth.guard';
import { type LimitKind, RateLimitService } from './rate-limit.service';

const LIMIT_KEY = 'momentra:limit';
export const Limit = (kind: LimitKind) => SetMetadata(LIMIT_KEY, kind);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limits: RateLimitService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const kind = this.reflector.get<LimitKind>(LIMIT_KEY, context.getHandler());
    if (!kind) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.userId) return false;
    await this.limits.consume(request.userId, kind);
    return true;
  }
}
