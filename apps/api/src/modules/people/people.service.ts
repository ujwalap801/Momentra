import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';

const idSchema = z.string().uuid();
const createSchema = z
  .object({
    requestId: idSchema,
    name: z.string().trim().min(1).max(120),
    notes: z.string().trim().max(5000).default(''),
  })
  .strict();
const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    notes: z.string().trim().max(5000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const relationshipSchema = z
  .object({
    toPersonId: idSchema,
    type: z.enum(['PARENT', 'CHILD', 'PARTNER', 'SIBLING', 'FRIEND', 'OTHER']),
  })
  .strict();
const dateSchema = z
  .object({
    kind: z.enum(['BIRTHDAY', 'ANNIVERSARY']),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    year: z.number().int().min(1).max(9999).nullable().optional(),
  })
  .strict();

function validateDate(value: z.infer<typeof dateSchema>) {
  const year = value.year ?? 2000;
  const date = new Date(0);
  date.setUTCFullYear(year, value.month - 1, value.day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== value.month - 1 ||
    date.getUTCDate() !== value.day
  )
    throw new BadRequestException('Invalid important date');
  return { ...value, year: value.year ?? null };
}

const personInclude = {
  importantDates: { orderBy: [{ month: 'asc' as const }, { day: 'asc' as const }] },
  outgoingRelationships: {
    include: { toPerson: { select: { id: true, name: true } } },
  },
  incomingRelationships: {
    include: { fromPerson: { select: { id: true, name: true } } },
  },
};

@Injectable()
export class PeopleService {
  constructor(private readonly db: DatabaseService) {}

  parseId(value: string) {
    if (!idSchema.safeParse(value).success)
      throw new BadRequestException('Invalid ID');
    return value;
  }
  parseCreate(value: unknown) {
    const parsed = createSchema.safeParse(value);
    if (!parsed.success) throw new BadRequestException('Invalid person');
    return parsed.data;
  }
  parseUpdate(value: unknown) {
    const parsed = updateSchema.safeParse(value);
    if (!parsed.success) throw new BadRequestException('Invalid person update');
    return parsed.data;
  }
  parseRelationship(value: unknown) {
    const parsed = relationshipSchema.safeParse(value);
    if (!parsed.success) throw new BadRequestException('Invalid relationship');
    return parsed.data;
  }
  parseDate(value: unknown) {
    const parsed = dateSchema.safeParse(value);
    if (!parsed.success)
      throw new BadRequestException('Invalid important date');
    return validateDate(parsed.data);
  }

  list(userId: string) {
    return this.db.person.findMany({
      where: { userId },
      include: personInclude,
      orderBy: { name: 'asc' },
      take: 100,
    });
  }

  async get(userId: string, id: string) {
    const person = await this.db.person.findFirst({
      where: { id, userId },
      include: personInclude,
    });
    if (!person) throw new NotFoundException('Person not found');
    return person;
  }

  async create(userId: string, input: z.infer<typeof createSchema>) {
    const person = await this.db.person.upsert({
      where: { userId_requestId: { userId, requestId: input.requestId } },
      create: { userId, ...input },
      update: {},
    });
    if (person.name !== input.name || person.notes !== input.notes)
      throw new ConflictException('Request ID was already used');
    return this.get(userId, person.id);
  }

  async update(
    userId: string,
    id: string,
    input: z.infer<typeof updateSchema>,
  ) {
    const existing = await this.get(userId, id);
    if (
      (input.name === undefined || input.name === existing.name) &&
      (input.notes === undefined || input.notes === existing.notes)
    )
      return existing;
    const updated = await this.db.person.updateMany({
      where: { id, userId },
      data: input,
    });
    if (updated.count !== 1) throw new NotFoundException('Person not found');
    return this.get(userId, id);
  }

  async remove(userId: string, id: string) {
    await this.db.person.deleteMany({ where: { id, userId } });
  }

  async addRelationship(
    userId: string,
    fromPersonId: string,
    input: z.infer<typeof relationshipSchema>,
  ) {
    if (fromPersonId === input.toPersonId)
      throw new BadRequestException('A person cannot be related to themselves');
    const people = await this.db.person.findMany({
      where: { userId, id: { in: [fromPersonId, input.toPersonId] } },
      select: { id: true },
    });
    if (people.length !== 2) throw new NotFoundException('Person not found');
    return this.db.personRelationship.upsert({
      where: {
        userId_fromPersonId_toPersonId_type: {
          userId,
          fromPersonId,
          toPersonId: input.toPersonId,
          type: input.type,
        },
      },
      create: {
        userId,
        fromPersonId,
        toPersonId: input.toPersonId,
        type: input.type,
      },
      update: {},
    });
  }

  async removeRelationship(
    userId: string,
    fromPersonId: string,
    relationshipId: string,
  ) {
    await this.db.personRelationship.deleteMany({
      where: { id: relationshipId, userId, fromPersonId },
    });
  }

  async addDate(
    userId: string,
    personId: string,
    input: ReturnType<PeopleService['parseDate']>,
  ) {
    const person = await this.db.person.findFirst({
      where: { id: personId, userId },
      select: { id: true },
    });
    if (!person) throw new NotFoundException('Person not found');
    const date = await this.db.importantDate.upsert({
      where: {
        userId_personId_kind_month_day: {
          userId,
          personId,
          kind: input.kind,
          month: input.month,
          day: input.day,
        },
      },
      create: { userId, personId, ...input },
      update: {},
    });
    if (date.year !== input.year)
      throw new ConflictException(
        'Important date already exists with a different year',
      );
    return date;
  }

  async updateDate(
    userId: string,
    personId: string,
    dateId: string,
    input: ReturnType<PeopleService['parseDate']>,
  ) {
    const current = await this.db.importantDate.findFirst({
      where: { id: dateId, userId, personId },
    });
    if (!current) throw new NotFoundException('Important date not found');
    if (
      current.kind === input.kind &&
      current.month === input.month &&
      current.day === input.day &&
      current.year === input.year
    )
      return current;
    try {
      await this.db.importantDate.updateMany({
        where: { id: dateId, userId, personId },
        data: input,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException('Important date already exists');
      throw error;
    }
    return this.db.importantDate.findFirstOrThrow({
      where: { id: dateId, userId, personId },
    });
  }

  async removeDate(userId: string, personId: string, dateId: string) {
    await this.db.importantDate.deleteMany({
      where: { id: dateId, userId, personId },
    });
  }
}
