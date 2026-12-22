import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';

const id = z.string().uuid();
const inputSchema = z
  .object({
    requestId: id,
    memoryId: id.nullable().optional(),
    title: z.string().trim().min(1).max(200),
    dueAt: z.string().datetime({ offset: true }),
    timezone: z.string().min(1).max(100),
    recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY']).default('NONE'),
    confirmed: z.literal(true),
  })
  .strict();
const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    dueAt: z.string().datetime({ offset: true }).optional(),
    timezone: z.string().min(1).max(100).optional(),
    recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY']).optional(),
    confirmed: z.literal(true),
  })
  .strict();

function validTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function validateTime(dueAt: string, timezone: string, requireFuture = true) {
  const date = new Date(dueAt);
  if (!validTimezone(timezone) || !Number.isFinite(date.getTime()))
    throw new BadRequestException('Invalid due date or timezone');
  if (requireFuture && date <= new Date())
    throw new BadRequestException('Reminder must be in the future');
  return date;
}

function localParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

export function nextOccurrence(
  dueAt: Date,
  timezone: string,
  recurrence: 'DAILY' | 'WEEKLY',
  now: Date,
) {
  const days = recurrence === 'DAILY' ? 1 : 7;
  let cursor = dueAt;
  for (let i = 0; i < 366; i++) {
    const local = localParts(cursor, timezone);
    const target = new Date(
      Date.UTC(
        local.year,
        local.month - 1,
        local.day + days,
        local.hour,
        local.minute,
        local.second,
      ),
    );
    const targetDate = target.toISOString().slice(0, 10);
    const targetTime = target.toISOString().slice(11, 19);
    const approximate = cursor.getTime() + days * 86_400_000;
    let result: Date | null = null;
    for (let delta = -180; delta <= 180; delta++) {
      const candidate = new Date(approximate + delta * 60_000);
      const value = localParts(candidate, timezone);
      const date = `${value.year}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`;
      const time = `${String(value.hour).padStart(2, '0')}:${String(value.minute).padStart(2, '0')}:${String(value.second).padStart(2, '0')}`;
      if (date === targetDate && time === targetTime) {
        result = candidate;
        break;
      }
    }
    // A wall time skipped by a DST transition moves to the next valid hour.
    cursor = result ?? new Date(approximate);
    if (cursor > now) return cursor;
  }
  throw new ConflictException('Could not calculate next occurrence');
}

@Injectable()
export class RemindersService {
  constructor(private readonly db: DatabaseService) {}

  parseId(value: string) {
    if (!id.safeParse(value).success)
      throw new BadRequestException('Invalid ID');
    return value;
  }
  parseCreate(value: unknown) {
    const result = inputSchema.safeParse(value);
    if (!result.success) throw new BadRequestException('Invalid reminder');
    return result.data;
  }
  parseUpdate(value: unknown) {
    const result = updateSchema.safeParse(value);
    if (!result.success || Object.keys(result.data).length === 1)
      throw new BadRequestException('Invalid reminder update');
    return result.data;
  }
  list(userId: string) {
    return this.db.reminder.findMany({
      where: { userId },
      orderBy: { dueAt: 'asc' },
      take: 100,
    });
  }
  async create(userId: string, input: z.infer<typeof inputSchema>) {
    const dueAt = validateTime(input.dueAt, input.timezone, false);
    if (input.memoryId) {
      const memory = await this.db.memory.findFirst({
        where: { id: input.memoryId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!memory) throw new NotFoundException('Memory not found');
    }
    const prior = await this.db.reminder.findUnique({
      where: { userId_requestId: { userId, requestId: input.requestId } },
    });
    if (!prior && dueAt <= new Date())
      throw new BadRequestException('Reminder must be in the future');
    const reminder =
      prior ??
      (await this.db.reminder.upsert({
        where: { userId_requestId: { userId, requestId: input.requestId } },
        create: {
          userId,
          requestId: input.requestId,
          memoryId: input.memoryId ?? null,
          title: input.title,
          dueAt,
          timezone: input.timezone,
          recurrence: input.recurrence,
        },
        update: {},
      }));
    if (
      reminder.title !== input.title ||
      reminder.dueAt.getTime() !== dueAt.getTime() ||
      reminder.timezone !== input.timezone ||
      reminder.recurrence !== input.recurrence ||
      reminder.memoryId !== (input.memoryId ?? null)
    )
      throw new ConflictException('Request ID was already used');
    return reminder;
  }
  async update(
    userId: string,
    reminderId: string,
    input: z.infer<typeof updateSchema>,
  ) {
    const existing = await this.db.reminder.findFirst({
      where: { id: reminderId, userId },
    });
    if (!existing) throw new NotFoundException('Reminder not found');
    if (existing.status === 'CANCELLED' || existing.status === 'COMPLETED')
      throw new ConflictException('Reminder is closed');
    const timezone = input.timezone ?? existing.timezone;
    const dueAt = input.dueAt
      ? validateTime(input.dueAt, timezone)
      : existing.dueAt;
    if (!validTimezone(timezone))
      throw new BadRequestException('Invalid timezone');
    return this.db.reminder.update({
      where: { id: reminderId },
      data: {
        title: input.title,
        dueAt,
        timezone,
        recurrence: input.recurrence,
        status: 'SCHEDULED',
      },
    });
  }
  async complete(userId: string, reminderId: string) {
    const reminder = await this.db.reminder.findFirst({
      where: { id: reminderId, userId },
    });
    if (!reminder) throw new NotFoundException('Reminder not found');
    if (reminder.status === 'CANCELLED')
      throw new ConflictException('Reminder was cancelled');
    if (reminder.status === 'COMPLETED') return reminder;
    if (reminder.recurrence === 'NONE')
      return this.db.reminder.update({
        where: { id: reminderId },
        data: { status: 'COMPLETED' },
      });
    const next = nextOccurrence(
      reminder.dueAt,
      reminder.timezone,
      reminder.recurrence,
      new Date(),
    );
    return this.db.reminder.update({
      where: { id: reminderId },
      data: { dueAt: next, status: 'SCHEDULED' },
    });
  }
  async cancel(userId: string, reminderId: string) {
    await this.db.reminder.updateMany({
      where: { id: reminderId, userId, status: { not: 'COMPLETED' } },
      data: { status: 'CANCELLED' },
    });
  }
}
