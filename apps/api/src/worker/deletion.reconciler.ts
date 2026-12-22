import type { DatabaseService } from '../modules/database/database.service';
import type { AudioStorage } from '../modules/media/audio-storage';
import type { CloudinaryDocumentStorage } from '../modules/media/cloudinary-document-storage';
import type { QdrantStore } from '../modules/rag/qdrant';
import { processIndexingJob } from './indexing.processor';
import { processVoiceJob } from './voice.processor';

export async function reconcileDeletedArtifacts(
  db: DatabaseService,
  store: QdrantStore | null,
  storage: AudioStorage | null,
  limit = 20,
  documentStorage?: Pick<CloudinaryDocumentStorage, 'remove'> | null,
) {
  if (store) {
    const memories = await db.memory.findMany({
      where: { deletedAt: { not: null }, indexStatus: { not: 'DELETED' } },
      orderBy: { updatedAt: 'asc' },
      take: limit,
      select: { id: true, userId: true, version: true },
    });
    for (const memory of memories) {
      try {
        await processIndexingJob(db, store, null, {
          memoryId: memory.id,
          userId: memory.userId,
          version: memory.version,
          action: 'delete',
        });
      } catch {
        await db.memory.updateMany({
          where: {
            id: memory.id,
            userId: memory.userId,
            deletedAt: { not: null },
            indexStatus: { not: 'DELETED' },
          },
          data: { updatedAt: new Date() },
        });
        console.error('Could not reconcile deleted vector');
      }
    }
  }
  if (storage || documentStorage) {
    const attachments = await db.attachment.findMany({
      where: {
        memory: { deletedAt: { not: null } },
        status: { not: 'DELETED' },
      },
      orderBy: { updatedAt: 'asc' },
      take: limit,
      select: { id: true, userId: true },
    });
    for (const attachment of attachments) {
      try {
        await processVoiceJob(
          db,
          storage,
          null,
          {
            attachmentId: attachment.id,
            userId: attachment.userId,
            action: 'delete',
          },
          documentStorage,
        );
      } catch {
        await db.attachment.updateMany({
          where: {
            id: attachment.id,
            userId: attachment.userId,
            status: { not: 'DELETED' },
          },
          data: { updatedAt: new Date() },
        });
        console.error('Could not reconcile deleted attachment');
      }
    }
  }
}
