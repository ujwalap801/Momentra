export type Candidate = { id: string; owner: string; score: number };
export type LexicalRecord = { id: string; owner: string; content: string };

const tokens = (value: string) =>
  (value.toLocaleLowerCase('en').match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (token) => token.length > 1,
  );

/** BM25 over an already owner-scoped, bounded synthetic evaluation corpus. */
export function lexicalRank(
  owner: string,
  query: string,
  records: LexicalRecord[],
  limit = 12,
): Candidate[] {
  const corpus = records.filter((record) => record.owner === owner);
  if (!corpus.length) return [];
  const terms = [...new Set(tokens(query))];
  if (!terms.length) return [];
  const documents = corpus.map((record) => {
    const words = tokens(record.content);
    const counts = new Map<string, number>();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    return { record, words, counts };
  });
  const averageLength =
    documents.reduce((sum, doc) => sum + doc.words.length, 0) /
    documents.length;
  const k1 = 1.2;
  const b = 0.75;
  return documents
    .map(({ record, words, counts }) => {
      let score = 0;
      for (const term of terms) {
        const frequency = counts.get(term) ?? 0;
        if (!frequency) continue;
        const matches = documents.filter((doc) => doc.counts.has(term)).length;
        const idf = Math.log(
          1 + (documents.length - matches + 0.5) / (matches + 0.5),
        );
        score +=
          (idf * frequency * (k1 + 1)) /
          (frequency + k1 * (1 - b + (b * words.length) / averageLength));
      }
      return { id: record.id, owner: record.owner, score };
    })
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** Fuse ranked candidate lists without trusting source ownership. */
export function reciprocalRankFusion(
  owner: string,
  lists: Candidate[][],
  limit = 12,
  k = 60,
): Candidate[] {
  if (!Number.isInteger(limit) || limit < 1 || !Number.isFinite(k) || k <= 0)
    throw new Error('Invalid fusion parameters');
  const scores = new Map<string, number>();
  for (const list of lists) {
    const seen = new Set<string>();
    const scoped = list.filter((candidate) => {
      if (candidate.owner !== owner || seen.has(candidate.id)) return false;
      seen.add(candidate.id);
      return true;
    });
    scoped.forEach((candidate, index) => {
      scores.set(
        candidate.id,
        (scores.get(candidate.id) ?? 0) + 1 / (k + index + 1),
      );
    });
  }
  return [...scores]
    .map(([id, score]) => ({ id, owner, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}
