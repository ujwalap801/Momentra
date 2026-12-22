import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { CloudinaryDocumentStorage } from '../media/cloudinary-document-storage';
import { audioStorageConfigured } from '../media/audio-storage';
import { parseLocalDate } from './local-date';

const allowedMime = new Set(['text/plain', 'application/pdf']);
const requestSchema = z
  .object({
    requestId: z.string().uuid(),
    filename: z.string().trim().min(1).max(200),
    localDate: z.string().optional(),
  })
  .strict();
type DocumentFile = { buffer: Buffer; mimetype: string; size: number };

export async function extractDocumentText(data: Buffer, mime: string) {
  if (mime === 'text/plain') {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      throw new BadRequestException('Text file must be UTF-8');
    }
    if (text.includes('\0')) throw new BadRequestException('Invalid text file');
    return text.trim();
  }
  if (mime !== 'application/pdf' || data.subarray(0, 5).toString() !== '%PDF-')
    throw new BadRequestException('Invalid PDF file');
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({
      data: new Uint8Array(data),
      useSystemFonts: false,
    });
    try {
      const document = await task.promise;
      if (document.numPages > 50)
        throw new BadRequestException('PDF exceeds the 50-page limit');
      const pages: string[] = [];
      for (let number = 1; number <= document.numPages; number++) {
        const page = await document.getPage(number);
        const content = await page.getTextContent();
        pages.push(
          content.items
            .flatMap((item) => ('str' in item ? [item.str] : []))
            .join(' '),
        );
        if (pages.join('\n').length > 20_000)
          throw new BadRequestException(
            'Document text exceeds 20,000 characters',
          );
      }
      return pages.join('\n').trim();
    } finally {
      await task.destroy();
    }
  } catch (cause) {
    if (cause instanceof BadRequestException) throw cause;
    throw new BadRequestException('Could not extract text from PDF');
  }
}

@Injectable()
export class DocumentService {
  constructor(private readonly db: DatabaseService) {}

  parseRequest(value: unknown) {
    let decoded = value;
    if (
      typeof value === 'object' &&
      value !== null &&
      'filename' in value &&
      typeof value.filename === 'string'
    ) {
      try {
        decoded = { ...value, filename: decodeURIComponent(value.filename) };
      } catch {
        throw new BadRequestException('Invalid filename encoding');
      }
    }
    const parsed = requestSchema.safeParse(decoded);
    if (!parsed.success)
      throw new BadRequestException('Invalid document request');
    if (/[\\/\r\n\0]/.test(parsed.data.filename))
      throw new BadRequestException('Invalid filename');
    if (parsed.data.localDate) parseLocalDate(parsed.data.localDate);
    return parsed.data;
  }

  async create(
    userId: string,
    input: z.infer<typeof requestSchema>,
    file: DocumentFile,
  ) {
    if (
      !file ||
      file.size < 1 ||
      file.size > 5_000_000 ||
      file.size !== file.buffer.length
    )
      throw new BadRequestException('Document must be between 1 byte and 5 MB');
    const mime = file.mimetype.split(';')[0].toLowerCase();
    if (!allowedMime.has(mime))
      throw new BadRequestException('Only text and PDF files are supported');
    const extension = mime === 'application/pdf' ? '.pdf' : '.txt';
    if (!input.filename.toLowerCase().endsWith(extension))
      throw new BadRequestException('Filename does not match file type');
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const existing = await this.db.attachment.findUnique({
      where: { userId_requestId: { userId, requestId: input.requestId } },
      include: { memory: true },
    });
    if (existing) {
      if (
        existing.sha256 !== sha256 ||
        existing.filename !== input.filename ||
        existing.memory.deletedAt
      )
        throw new ConflictException(
          'Request ID was already used for another document',
        );
      return existing.memory;
    }
    const text = await extractDocumentText(file.buffer, mime);
    if (!text || text.length > 20_000)
      throw new BadRequestException(
        'Document must contain 1–20,000 extractable characters',
      );
    if (!audioStorageConfigured())
      throw new ServiceUnavailableException(
        'Private document storage is not configured',
      );
    const storage = new CloudinaryDocumentStorage();
    const publicId = `momentra/documents/${userId}/${randomUUID()}${extension}`;
    let uploaded: { assetId: string; publicId: string };
    try {
      uploaded = await storage.upload(file.buffer, mime, publicId);
    } catch {
      throw new ServiceUnavailableException('Could not store document');
    }
    try {
      return await this.db.$transaction(async (tx) => {
        const memory = await tx.memory.create({
          data: {
            userId,
            kind: 'DOCUMENT',
            content: text,
            ...(input.localDate
              ? { localDate: parseLocalDate(input.localDate) }
              : {}),
          },
        });
        await tx.attachment.create({
          data: {
            userId,
            memoryId: memory.id,
            requestId: input.requestId,
            assetId: uploaded.assetId,
            publicId: uploaded.publicId,
            mime,
            filename: input.filename,
            sha256,
            status: 'READY',
          },
        });
        if (memory.localDate)
          await tx.memorySummary.updateMany({
            where: {
              userId,
              periodStart: { lte: memory.localDate },
              periodEnd: { gte: memory.localDate },
            },
            data: { status: 'FAILED', content: '', sourceVersions: [] },
          });
        await tx.outboxEvent.create({
          data: {
            userId,
            type: 'memory.index.requested',
            payload: { memoryId: memory.id, version: memory.version },
          },
        });
        return memory;
      });
    } catch (cause) {
      await storage.remove(uploaded.publicId).catch(() => undefined);
      if (
        typeof cause === 'object' &&
        cause !== null &&
        'code' in cause &&
        cause.code === 'P2002'
      ) {
        const concurrent = await this.db.attachment.findUnique({
          where: { userId_requestId: { userId, requestId: input.requestId } },
          include: { memory: true },
        });
        if (
          concurrent &&
          concurrent.sha256 === sha256 &&
          concurrent.filename === input.filename &&
          !concurrent.memory.deletedAt
        )
          return concurrent.memory;
      }
      throw cause;
    }
  }

  async download(userId: string, memoryId: string) {
    if (!z.string().uuid().safeParse(memoryId).success)
      throw new BadRequestException('Invalid memory ID');
    const attachment = await this.db.attachment.findFirst({
      where: {
        userId,
        memoryId,
        status: 'READY',
        memory: { deletedAt: null, kind: 'DOCUMENT' },
      },
    });
    if (!attachment) throw new NotFoundException('Document not found');
    if (!audioStorageConfigured())
      throw new ServiceUnavailableException(
        'Private document storage is not configured',
      );
    try {
      const data = await new CloudinaryDocumentStorage().download(
        attachment.assetId,
      );
      return {
        data,
        mime: attachment.mime,
        filename: attachment.filename || 'document',
      };
    } catch {
      throw new ServiceUnavailableException('Could not load document');
    }
  }
}
