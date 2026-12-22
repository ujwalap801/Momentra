export type TextChunk = { ordinal: number; text: string };

// A bounded, deterministic baseline. Token-aware chunking can replace this after evaluation.
export function chunkText(
  content: string,
  maxChars = 1800,
  overlap = 180,
): TextChunk[] {
  const text = content.trim();
  if (!text) return [];
  if (maxChars < 100 || overlap < 0 || overlap >= maxChars)
    throw new Error('Invalid chunk settings');
  const chunks: TextChunk[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      const boundary = Math.max(
        text.lastIndexOf('\n', end),
        text.lastIndexOf('. ', end),
      );
      if (boundary > start + maxChars / 2) end = boundary + 1;
    }
    const value = text.slice(start, end).trim();
    if (value) chunks.push({ ordinal: chunks.length, text: value });
    if (end === text.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}
