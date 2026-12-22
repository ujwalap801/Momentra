import type { DatabaseService } from '../modules/database/database.service';
import type { TranscriptionAdapter } from '../modules/ai/ai-adapter';
import type { AudioStorage } from '../modules/media/audio-storage';
import type { CloudinaryDocumentStorage } from '../modules/media/cloudinary-document-storage';
import type { VoiceJob } from './voice.queue';

export async function processVoiceJob(
  db: DatabaseService,
  storage: AudioStorage | null,
  ai: TranscriptionAdapter | null,
  job: VoiceJob,
  documentStorage?: Pick<CloudinaryDocumentStorage, 'remove'> | null,
) {
  const attachment = await db.attachment.findFirst({
    where: { id: job.attachmentId, userId: job.userId },
    include: { memory: true },
  });
  if (!attachment) return;
  if (job.action === 'delete') {
    if (!attachment.memory.deletedAt || attachment.status === 'DELETED') return;
    if (attachment.memory.kind === 'DOCUMENT') {
      if (!documentStorage)
        throw new Error('Document storage is not configured');
      await documentStorage.remove(attachment.publicId);
    } else {
      if (!storage) throw new Error('Audio storage is not configured');
      await storage.remove(attachment.publicId);
    }
    await db.attachment.updateMany({
      where: { id: attachment.id, userId: job.userId },
      data: { status: 'DELETED' },
    });
    return;
  }
  if (attachment.memory.deletedAt || attachment.status !== 'PENDING') return;
  if (attachment.memory.kind === 'DOCUMENT') return;
  if (!storage || !ai) throw new Error('Transcription is not configured');
  const audio = await storage.download(attachment.assetId);
  const transcript = await ai.transcribe(audio, attachment.mime);
  if (!transcript.trim() || transcript.length > 20000)
    throw new Error('Invalid transcription result');
  await db.$transaction(async (tx) => {
    const claimed = await tx.memory.updateMany({
      where: {
        id: attachment.memoryId,
        userId: job.userId,
        deletedAt: null,
        version: attachment.memory.version,
        content: '',
      },
      data: {
        content: transcript.trim(),
        version: { increment: 1 },
        indexStatus: 'PENDING',
      },
    });
    if (claimed.count !== 1) return;
    await tx.attachment.updateMany({
      where: { id: attachment.id, userId: job.userId, status: 'PENDING' },
      data: { status: 'READY' },
    });
    if (attachment.memory.localDate) {
      await tx.memorySummary.updateMany({
        where: {
          userId: job.userId,
          periodStart: { lte: attachment.memory.localDate },
          periodEnd: { gte: attachment.memory.localDate },
        },
        data: { status: 'FAILED', content: '', sourceVersions: [] },
      });
    }
    await tx.outboxEvent.create({
      data: {
        userId: job.userId,
        type: 'memory.index.requested',
        payload: {
          memoryId: attachment.memoryId,
          version: attachment.memory.version + 1,
        },
      },
    });
  });
}
