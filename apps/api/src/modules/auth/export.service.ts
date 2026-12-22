import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

const MAX_ROWS = 10_000;

@Injectable()
export class ExportService {
  constructor(private readonly db: DatabaseService) {}

  async export(userId: string) {
    return this.db.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            displayName: true,
            timezone: true,
            createdAt: true,
          },
        });
        if (!user) throw new NotFoundException('Account not found');
        const [
          memories,
          journals,
          people,
          relationships,
          importantDates,
          reminders,
          conversations,
          messages,
          summaries,
          calendarEvents,
          attachments,
        ] = await Promise.all([
          tx.memory.findMany({
            where: { userId, deletedAt: null },
            orderBy: { createdAt: 'asc' },
            take: MAX_ROWS + 1,
            select: {
              id: true,
              kind: true,
              content: true,
              occurredAt: true,
              localDate: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
          tx.journalEntry.findMany({
            where: { userId, memory: { deletedAt: null } },
            take: MAX_ROWS + 1,
            select: { journalDate: true, memoryId: true },
          }),
          tx.person.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: { id: true, name: true, notes: true, createdAt: true },
          }),
          tx.personRelationship.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: { fromPersonId: true, toPersonId: true, type: true },
          }),
          tx.importantDate.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: {
              personId: true,
              kind: true,
              month: true,
              day: true,
              year: true,
            },
          }),
          tx.reminder.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: {
              id: true,
              title: true,
              dueAt: true,
              timezone: true,
              recurrence: true,
              status: true,
              memoryId: true,
            },
          }),
          tx.conversation.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: { id: true, title: true, createdAt: true },
          }),
          tx.message.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: {
              id: true,
              conversationId: true,
              role: true,
              mode: true,
              content: true,
              sourceRefs: true,
              createdAt: true,
            },
          }),
          tx.memorySummary.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: {
              period: true,
              periodStart: true,
              periodEnd: true,
              content: true,
              status: true,
            },
          }),
          tx.calendarEvent.findMany({
            where: { userId },
            take: MAX_ROWS + 1,
            select: {
              id: true,
              externalId: true,
              status: true,
              proposal: { select: { payload: true } },
            },
          }),
          tx.attachment.findMany({
            where: { userId, memory: { deletedAt: null } },
            take: MAX_ROWS + 1,
            select: {
              memoryId: true,
              mime: true,
              status: true,
              createdAt: true,
            },
          }),
        ]);
        const collections = {
          memories,
          journals,
          people,
          relationships,
          importantDates,
          reminders,
          conversations,
          messages,
          summaries,
          calendarEvents,
          attachments,
        };
        if (Object.values(collections).some((items) => items.length > MAX_ROWS))
          throw new PayloadTooLargeException(
            'Account export exceeds the current limit',
          );
        return {
          format: 'momentra-export-v1',
          exportedAt: new Date().toISOString(),
          user,
          ...collections,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
