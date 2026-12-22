function evaluate(cases, rankings) {
  if (cases.length !== rankings.length)
    throw new Error('Every query needs a ranking');
  let hits = 0,
    reciprocalRank = 0,
    leaks = 0;
  const details = cases.map((item, index) => {
    const ranking = rankings[index];
    const foreign = ranking.filter((entry) => entry.owner !== item.owner);
    leaks += foreign.length;
    const position = ranking.findIndex((entry) => entry.id === item.expectedId);
    if (position >= 0 && position < 5) hits++;
    if (position >= 0) reciprocalRank += 1 / (position + 1);
    return {
      query: item.query,
      expectedId: item.expectedId,
      rank: position < 0 ? null : position + 1,
      foreignIds: foreign.map((entry) => entry.id),
    };
  });
  return {
    count: cases.length,
    recallAt5: hits / cases.length,
    mrr: reciprocalRank / cases.length,
    ownerLeaks: leaks,
    details,
  };
}
function cosine(a, b) {
  if (a.length !== b.length || !a.length)
    throw new Error('Embedding dimensions differ');
  let dot = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] ** 2;
    normB += b[i] ** 2;
  }
  if (!normA || !normB) throw new Error('Zero-length embedding');
  return dot / Math.sqrt(normA * normB);
}
module.exports = { evaluate, cosine };
