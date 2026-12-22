export interface EmbeddingAdapter {
  dimension: number;
  embedDocument(text: string): Promise<number[]>;
  embedQuery(text: string): Promise<number[]>;
}

export interface GenerationAdapter {
  answer(
    question: string,
    evidence: { memoryId: string; content: string }[],
    mode?: 'ANSWER' | 'SUPPORT',
  ): Promise<string>;
}

export interface SummaryAdapter {
  summarize(
    period: string,
    sources: { id: string; date: string; content: string }[],
  ): Promise<string>;
}

export interface TranscriptionAdapter {
  transcribe(audio: Buffer, mime: string): Promise<string>;
}

export function transcriptionConfigured(env: NodeJS.ProcessEnv = process.env) {
  return [
    'AI_TRANSCRIPTION_PROVIDER',
    'AI_TRANSCRIPTION_MODEL',
    'AI_TRANSCRIPTION_API_KEY',
  ].every((key) => Boolean(env[key]?.trim()));
}

export function embeddingConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return [
    'AI_EMBEDDING_PROVIDER',
    'AI_EMBEDDING_MODEL',
    'AI_EMBEDDING_API_KEY',
    'AI_EMBEDDING_DIMENSION',
    'QDRANT_COLLECTION',
  ].every((key) => Boolean(env[key]?.trim()));
}

export function generationConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return [
    'AI_GENERATION_PROVIDER',
    'AI_GENERATION_MODEL',
    'AI_GENERATION_API_KEY',
  ].every((key) => Boolean(env[key]?.trim()));
}
