import { Queue } from 'bullmq';
import { readRedisUrl } from '@momentra/config';

export const VOICE_QUEUE = 'voice-processing';
export type VoiceJob = {
  attachmentId: string;
  userId: string;
  action: 'transcribe' | 'delete';
};
export function createVoiceQueue() {
  return new Queue<VoiceJob>(VOICE_QUEUE, {
    connection: { url: readRedisUrl(process.env) },
  });
}
