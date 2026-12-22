import type { Evidence } from './retrieval';

export function citedSources(
  answer: string,
  evidence: Evidence[],
): { memoryId: string; version: number }[] | null {
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((match) =>
    Number(match[1]),
  );
  if (
    !cited.length ||
    cited.some((index) => index < 1 || index > evidence.length)
  )
    return null;
  return [...new Set(cited)].map((index) => ({
    memoryId: evidence[index - 1].memoryId,
    version: evidence[index - 1].version,
  }));
}
