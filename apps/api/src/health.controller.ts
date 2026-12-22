import type { HealthResponse } from '@momentra/contracts';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './modules/database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}
  @Get('live')
  live(): HealthResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<HealthResponse> {
    try {
      await this.database.$queryRawUnsafe('SELECT 1');
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('PostgreSQL is unavailable');
    }
  }
}
