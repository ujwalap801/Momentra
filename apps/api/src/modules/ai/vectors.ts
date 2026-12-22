export function normalizeEmbedding(
  values: number[],
  dimension: number,
): number[] {
  if (
    values.length !== dimension ||
    values.some((value) => !Number.isFinite(value))
  )
    throw new Error('Embedding dimension or values do not match configuration');
  const magnitude = Math.hypot(...values);
  if (!Number.isFinite(magnitude) || magnitude === 0)
    throw new Error('Embedding vector has no usable magnitude');
  return values.map((value) => value / magnitude);
}
