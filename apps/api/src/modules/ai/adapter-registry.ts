import type {
  EmbeddingAdapter,
  GenerationAdapter,
  SummaryAdapter,
  TranscriptionAdapter,
} from './ai-adapter';
import {
  googleEmbeddingAdapter,
  googleGenerationAdapter,
  googleSummaryAdapter,
  googleTranscriptionAdapter,
} from './google.adapter';

function required(env: NodeJS.ProcessEnv, key: string) {
  const value = env[key]?.trim();
  if (!value) throw new Error(`${key} is required for AI integration`);
  return value;
}

export function createTranscriptionAdapter(
  env: NodeJS.ProcessEnv = process.env,
): TranscriptionAdapter {
  const provider = required(env, 'AI_TRANSCRIPTION_PROVIDER');
  const model = required(env, 'AI_TRANSCRIPTION_MODEL');
  const key = required(env, 'AI_TRANSCRIPTION_API_KEY');
  const fallbacks = (env.AI_TRANSCRIPTION_FALLBACK_MODELS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const models = [...new Set([model, ...fallbacks])];
  if (models.length > 3)
    throw new Error('Configure at most three transcription models');
  switch (provider) {
    case 'google':
      return googleTranscriptionAdapter(models, key);
    default:
      throw new Error(`Unsupported transcription provider: ${provider}`);
  }
}

export function createSummaryAdapter(
  env: NodeJS.ProcessEnv = process.env,
): SummaryAdapter {
  const provider = required(env, 'AI_GENERATION_PROVIDER');
  const model = required(env, 'AI_GENERATION_MODEL');
  const key = required(env, 'AI_GENERATION_API_KEY');
  const fallbacks = (env.AI_GENERATION_FALLBACK_MODELS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const models = [...new Set([model, ...fallbacks])];
  if (models.length > 3)
    throw new Error('Configure at most three generation models');
  switch (provider) {
    case 'google':
      return googleSummaryAdapter(models, key);
    default:
      throw new Error(`Unsupported generation provider: ${provider}`);
  }
}

export function createEmbeddingAdapter(
  env: NodeJS.ProcessEnv = process.env,
): EmbeddingAdapter {
  const provider = required(env, 'AI_EMBEDDING_PROVIDER');
  const model = required(env, 'AI_EMBEDDING_MODEL');
  const key = required(env, 'AI_EMBEDDING_API_KEY');
  const dimension = Number(required(env, 'AI_EMBEDDING_DIMENSION'));
  if (!Number.isInteger(dimension) || dimension < 128 || dimension > 4096)
    throw new Error(
      'AI_EMBEDDING_DIMENSION must be an integer from 128 to 4096',
    );
  switch (provider) {
    case 'google':
      return googleEmbeddingAdapter(model, key, dimension);
    default:
      throw new Error(`Unsupported embedding provider: ${provider}`);
  }
}

export function createGenerationAdapter(
  env: NodeJS.ProcessEnv = process.env,
): GenerationAdapter {
  const provider = required(env, 'AI_GENERATION_PROVIDER');
  const model = required(env, 'AI_GENERATION_MODEL');
  const key = required(env, 'AI_GENERATION_API_KEY');
  const fallbacks = (env.AI_GENERATION_FALLBACK_MODELS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const models = [...new Set([model, ...fallbacks])];
  if (models.length > 3)
    throw new Error('Configure at most three generation models');
  switch (provider) {
    case 'google':
      return googleGenerationAdapter(models, key);
    default:
      throw new Error(`Unsupported generation provider: ${provider}`);
  }
}
