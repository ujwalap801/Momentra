import { Queue } from 'bullmq';
import { readRedisUrl } from '@momentra/config';

export const INDEXING_QUEUE = 'memory-indexing';
export type IndexingJob = {
  memoryId: string;
  version: number;
  userId: string;
  action: 'index' | 'delete';
};
export function indexingJobId(job: IndexingJob) {
  return `${job.action}-${job.memoryId}-${job.version}`;
}
export function createIndexingQueue() {
  return new Queue<IndexingJob>(INDEXING_QUEUE, {
    connection: { url: readRedisUrl(process.env) },
  });
}
