export class GenerationUnavailableError extends Error {
  constructor() {
    super('Configured generation models are temporarily unavailable');
    this.name = 'GenerationUnavailableError';
  }
}

export function isRecoverableModelError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    statusCode?: unknown;
    status?: unknown;
    name?: unknown;
  };
  const status = candidate.statusCode ?? candidate.status;
  if (typeof status === 'number')
    return status === 404 || status === 429 || status >= 500;
  return candidate.name === 'AbortError' || candidate.name === 'TimeoutError';
}

export async function runWithModelFallback<T>(
  models: readonly string[],
  run: (model: string) => Promise<T>,
): Promise<T> {
  if (models.length === 0)
    throw new Error('At least one generation model is required');
  for (const model of models) {
    try {
      return await run(model);
    } catch (error) {
      if (!isRecoverableModelError(error)) throw error;
    }
  }
  throw new GenerationUnavailableError();
}
