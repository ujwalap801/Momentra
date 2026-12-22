import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard';
import { DatabaseService } from '../database/database.service';

const querySchema = z.string().trim().min(2).max(100);

@UseGuards(AuthGuard)
@Controller('search')
export class SearchController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async search(
    @Req() request: AuthenticatedRequest,
    @Query('q') query?: string,
  ) {
    const parsed = querySchema.safeParse(query);
    if (!parsed.success)
      throw new BadRequestException('Search query must be 2–100 characters');
    const userId = request.userId!;
    const term = parsed.data;
    const [memories, people] = await Promise.all([
      this.db.memory.findMany({
        where: {
          userId,
          deletedAt: null,
          content: { contains: term, mode: 'insensitive' },
        },
        select: { id: true, content: true, kind: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.db.person.findMany({
        where: {
          userId,
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { notes: { contains: term, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, notes: true },
        orderBy: { name: 'asc' },
        take: 50,
      }),
    ]);
    return { memories, people };
  }
}
