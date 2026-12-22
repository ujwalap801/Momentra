import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { embeddingConfigured, generationConfigured } from '../ai/ai-adapter';
import {
  createEmbeddingAdapter,
  createGenerationAdapter,
} from '../ai/adapter-registry';
import { QdrantStore } from '../rag/qdrant';
import { hydrateEvidence } from '../rag/retrieval';
import { citedSources } from '../rag/citations';
import { GenerationUnavailableError } from '../ai/model-fallback';

const requestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  requestId: z.string().uuid(),
  mode: z.enum(['ANSWER', 'SUPPORT']).default('ANSWER'),
  attachedMemoryId: z.string().uuid().optional(),
});

function attachedId(sourceRefs: unknown): string | null {
  if (!Array.isArray(sourceRefs) || sourceRefs.length !== 1) return null;
  const item: unknown = sourceRefs[0];
  return typeof item === 'object' &&
    item !== null &&
    'memoryId' in item &&
    typeof item.memoryId === 'string'
    ? item.memoryId
    : null;
}

export function excerptForQuestion(
  content: string,
  question: string,
  limit = 5000,
) {
  if (content.length <= limit) return content;
  const terms = [
    ...new Set(question.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []),
  ];
  let bestStart = 0;
  let bestScore = -1;
  for (
    let start = 0;
    start < content.length;
    start += Math.max(1, limit - 500)
  ) {
    const candidate = content.slice(start, start + limit).toLocaleLowerCase();
    const score = terms.reduce(
      (sum, term) => sum + (candidate.includes(term) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      bestStart = start;
    }
  }
  return content.slice(bestStart, bestStart + limit);
}

export function isCrisisMessage(value: string) {
  return /\b(suicid\w*|kill myself|end my life|ending my life|hurt myself|self[ -]?harm|want to die)\b/i.test(
    value,
  );
}

const crisisReply =
  'I’m sorry you’re facing this. If you might hurt yourself or are in immediate danger, contact local emergency services now. Please reach out to someone you trust who can stay with you, and consider speaking with a health professional.';

export async function sourcesStillCurrent(
  db: Pick<DatabaseService, 'memory'>,
  userId: string,
  sources: { memoryId: string; version: number }[],
) {
  const current = await db.memory.findMany({
    where: {
      id: { in: sources.map((source) => source.memoryId) },
      userId,
      deletedAt: null,
    },
    select: { id: true, version: true },
  });
  const versions = new Map(
    current.map((memory) => [memory.id, memory.version]),
  );
  return sources.every(
    (source) => versions.get(source.memoryId) === source.version,
  );
}

@Injectable()
export class ChatService {
  constructor(private readonly db: DatabaseService) {}

  parseRequest(value: unknown) {
    const parsed = requestSchema.safeParse(value);
    if (!parsed.success)
      throw new BadRequestException('Invalid question or request ID');
    return parsed.data;
  }

  parseId(value: string) {
    if (!z.string().uuid().safeParse(value).success)
      throw new BadRequestException('Invalid conversation ID');
    return value;
  }

  list(userId: string) {
    return this.db.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
  }

  create(userId: string) {
    return this.db.conversation.create({
      data: { userId, title: 'New conversation' },
    });
  }

  async messages(userId: string, conversationId: string) {
    await this.requireConversation(userId, conversationId);
    return this.db.message.findMany({
      where: { userId, conversationId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  private async requireConversation(userId: string, id: string) {
    const conversation = await this.db.conversation.findFirst({
      where: { id, userId },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async answer(
    userId: string,
    conversationId: string,
    input: z.infer<typeof requestSchema>,
  ) {
    await this.requireConversation(userId, conversationId);
    const existing = await this.db.message.findUnique({
      where: {
        conversationId_requestId: {
          conversationId,
          requestId: input.requestId,
        },
      },
    });
    if (existing) {
      if (
        existing.userId !== userId ||
        existing.content !== input.question ||
        existing.mode !== input.mode ||
        attachedId(existing.sourceRefs) !== (input.attachedMemoryId ?? null)
      )
        throw new BadRequestException('Request ID was already used');
      const reply = await this.db.message.findUnique({
        where: { replyToId: existing.id },
      });
      if (reply) return { answer: reply.content, sources: reply.sourceRefs };
    }
    let attachedEvidence: {
      memoryId: string;
      version: number;
      content: string;
      score: number;
    } | null = null;
    if (input.attachedMemoryId) {
      const memory = await this.db.memory.findFirst({
        where: {
          id: input.attachedMemoryId,
          userId,
          kind: 'DOCUMENT',
          deletedAt: null,
          indexStatus: 'INDEXED',
        },
        select: {
          id: true,
          version: true,
          content: true,
          attachment: { select: { status: true } },
        },
      });
      if (
        !memory ||
        memory.attachment?.status !== 'READY' ||
        !memory.content.trim()
      )
        throw new NotFoundException(
          'Attached document is not ready or does not belong to you',
        );
      if (
        existing &&
        Array.isArray(existing.sourceRefs) &&
        typeof existing.sourceRefs[0] === 'object' &&
        existing.sourceRefs[0] !== null &&
        'version' in existing.sourceRefs[0] &&
        existing.sourceRefs[0].version !== memory.version
      )
        throw new ConflictException(
          'Attached document changed; start a new question',
        );
      attachedEvidence = {
        memoryId: memory.id,
        version: memory.version,
        content: excerptForQuestion(memory.content, input.question),
        score: 1,
      };
    }
    const userMessage =
      existing ??
      (await this.db.message.upsert({
        where: {
          conversationId_requestId: {
            conversationId,
            requestId: input.requestId,
          },
        },
        create: {
          userId,
          conversationId,
          role: 'USER',
          mode: input.mode,
          content: input.question,
          requestId: input.requestId,
          sourceRefs: attachedEvidence
            ? [
                {
                  memoryId: attachedEvidence.memoryId,
                  version: attachedEvidence.version,
                },
              ]
            : [],
        },
        update: {},
      }));
    if (
      userMessage.content !== input.question ||
      userMessage.userId !== userId ||
      userMessage.mode !== input.mode ||
      attachedId(userMessage.sourceRefs) !== (input.attachedMemoryId ?? null)
    )
      throw new BadRequestException('Request ID was already used');

    if (input.mode === 'SUPPORT' && isCrisisMessage(input.question)) {
      const reply = await this.db.message.upsert({
        where: { replyToId: userMessage.id },
        create: {
          userId,
          conversationId,
          role: 'ASSISTANT',
          mode: input.mode,
          content: crisisReply,
          sourceRefs: [],
          replyToId: userMessage.id,
        },
        update: {},
      });
      return { answer: reply.content, sources: reply.sourceRefs };
    }
    if (
      (!attachedEvidence && !embeddingConfigured()) ||
      !generationConfigured()
    )
      throw new ServiceUnavailableException('AI is not configured');

    const generation = createGenerationAdapter();
    let evidence;
    if (attachedEvidence) {
      evidence = [attachedEvidence];
    } else {
      const embedding = createEmbeddingAdapter();
      const store = new QdrantStore();
      try {
        await store.ensureCollection(embedding.dimension);
        const vector = await embedding.embedQuery(input.question);
        const hits = await store.search(userId, vector);
        evidence = await hydrateEvidence(this.db, userId, hits);
      } catch {
        throw new ServiceUnavailableException(
          'Memory search is temporarily unavailable',
        );
      }
    }
    let answer =
      input.mode === 'SUPPORT'
        ? 'I do not have enough saved context to offer a personal reflection yet. You can share a memory or journal entry first.'
        : 'I could not find a saved memory that answers that question.';
    let sources: { memoryId: string; version: number }[] = [];
    if (evidence.length) {
      let generated: string;
      try {
        generated = await generation.answer(
          input.question,
          evidence,
          input.mode,
        );
      } catch (error) {
        if (error instanceof GenerationUnavailableError)
          throw new ServiceUnavailableException(
            'AI models are temporarily unavailable',
          );
        throw new ServiceUnavailableException(
          'AI generation is temporarily unavailable',
        );
      }
      const validated = citedSources(generated, evidence);
      if (validated) {
        if (await sourcesStillCurrent(this.db, userId, validated)) {
          answer = generated;
          sources = validated;
        } else {
          answer = 'A source changed while I was answering. Please ask again.';
        }
      } else {
        answer =
          'I found related memories but could not verify a cited answer. Please try asking more specifically.';
      }
    }
    const reply = await this.db.message.upsert({
      where: { replyToId: userMessage.id },
      create: {
        userId,
        conversationId,
        role: 'ASSISTANT',
        mode: input.mode,
        content: answer,
        sourceRefs: sources,
        replyToId: userMessage.id,
      },
      update: {},
    });
    return { answer: reply.content, sources: reply.sourceRefs };
  }
}
