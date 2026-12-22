import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { audioStorageConfigured } from '../media/audio-storage';
import { CloudinaryAudioStorage } from '../media/cloudinary-storage';
import { transcriptionConfigured } from '../ai/ai-adapter';
import { parseLocalDate } from './local-date';

const allowedMime = new Set(['audio/webm', 'audio/mp4', 'audio/ogg']);
const requestSchema = z
  .object({ requestId: z.string().uuid(), localDate: z.string().optional() })
  .strict();
type AudioFile = { buffer: Buffer; mimetype: string; size: number };

@Injectable()
export class VoiceService {
  constructor(private readonly db: DatabaseService) {}

  parseRequest(body: unknown) {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Invalid voice request');
    if (parsed.data.localDate) parseLocalDate(parsed.data.localDate);
    return parsed.data;
  }

  async create(
    userId: string,
    input: z.infer<typeof requestSchema>,
    file?: AudioFile,
  ) {
    const existing = await this.db.attachment.findUnique({
      where: { userId_requestId: { userId, requestId: input.requestId } },
      include: { memory: true },
    });
    if (existing) return existing.memory;
    if (
      !file ||
      file.size < 1 ||
      file.size > 5_000_000 ||
      file.buffer.length !== file.size
    )
      throw new BadRequestException(
        'Recording must be between 1 byte and 5 MB',
      );
    const mime = file.mimetype.split(';')[0].toLowerCase();
    if (!allowedMime.has(mime))
      throw new BadRequestException('Unsupported audio format');
    if (!audioStorageConfigured() || !transcriptionConfigured())
      throw new ServiceUnavailableException('Voice capture is not configured');
    const storage = new CloudinaryAudioStorage();
    const publicId = `momentra/voice/${userId}/${randomUUID()}`;
    let uploaded: { assetId: string; publicId: string };
    try {
      uploaded = await storage.upload(file.buffer, mime, publicId);
    } catch (error) {
      const detail =
        error instanceof Error ? error.message.slice(0, 240) : 'Unknown error';
      console.error('Voice audio upload failed:', detail);
      throw new ServiceUnavailableException('Could not store recording');
    }
    try {
      return await this.db.$transaction(async (tx) => {
        const memory = await tx.memory.create({
          data: {
            userId,
            kind: 'VOICE',
            content: '',
            ...(input.localDate
              ? { localDate: parseLocalDate(input.localDate) }
              : {}),
          },
        });
        const attachment = await tx.attachment.create({
          data: {
            userId,
            memoryId: memory.id,
            requestId: input.requestId,
            assetId: uploaded.assetId,
            publicId: uploaded.publicId,
            mime,
          },
        });
        await tx.outboxEvent.create({
          data: {
            userId,
            type: 'voice.transcribe.requested',
            payload: { attachmentId: attachment.id },
          },
        });
        return memory;
      });
    } catch (error) {
      await storage.remove(uploaded.publicId).catch(() => undefined);
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const concurrent = await this.db.attachment.findUnique({
          where: { userId_requestId: { userId, requestId: input.requestId } },
          include: { memory: true },
        });
        if (concurrent) return concurrent.memory;
      }
      throw error;
    }
  }

  async retry(userId: string, memoryId: string) {
    if (!z.string().uuid().safeParse(memoryId).success)
      throw new BadRequestException('Invalid memory ID');
    if (!transcriptionConfigured() || !audioStorageConfigured())
      throw new ServiceUnavailableException(
        'Transcription or audio storage is not configured',
      );
    return this.db.$transaction(async (tx) => {
      const attachment = await tx.attachment.findFirst({
        where: { userId, memoryId },
        include: { memory: true },
      });
      if (!attachment || attachment.memory.deletedAt)
        throw new NotFoundException('Voice memory not found');
      if (attachment.status === 'READY') return attachment.memory;
      if (attachment.status === 'PENDING') return attachment.memory;
      if (attachment.status !== 'FAILED')
        throw new ConflictException('Recording cannot be retried');
      await tx.attachment.update({
        where: { id: attachment.id },
        data: { status: 'PENDING' },
      });
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'voice.transcribe.requested',
          payload: { attachmentId: attachment.id },
        },
      });
      return attachment.memory;
    });
  }

  async audio(userId: string, memoryId: string) {
    if (!z.string().uuid().safeParse(memoryId).success)
      throw new BadRequestException('Invalid memory ID');
    const attachment = await this.db.attachment.findFirst({
      where: { userId, memoryId, memory: { deletedAt: null } },
    });
    if (!attachment || attachment.status === 'DELETED')
      throw new NotFoundException('Recording not found');
    if (!audioStorageConfigured())
      throw new ServiceUnavailableException('Audio storage is not configured');
    try {
      const data = await new CloudinaryAudioStorage().download(
        attachment.assetId,
      );
      return { data, mime: attachment.mime };
    } catch {
      throw new ServiceUnavailableException('Could not load recording');
    }
  }
}
