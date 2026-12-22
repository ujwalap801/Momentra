import { Queue } from 'bullmq';
import { readRedisUrl } from '@momentra/config';

export const SUMMARY_QUEUE = 'memory-summaries';
export type SummaryJob = {
  summaryId: string;
  userId: string;
  updatedAt: string;
};
export function createSummaryQueue() {
  return new Queue<SummaryJob>(SUMMARY_QUEUE, {
    connection: { url: readRedisUrl(process.env) },
  });
}
