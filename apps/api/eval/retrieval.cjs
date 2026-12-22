const { writeFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { performance } = require('node:perf_hooks');
const { records, cases, attackCases } = require('./retrieval-fixtures.cjs');
const { evaluate, cosine } = require('./retrieval-metrics.cjs');
const {
  lexicalRank,
  reciprocalRankFusion,
} = require('../dist/modules/rag/hybrid-comparison.js');
const {
  createEmbeddingAdapter,
} = require('../dist/modules/ai/adapter-registry.js');

async function main() {
  if (!process.argv.includes('--live')) {
    const lexical = evaluate(
      cases,
      cases.map((item) => lexicalRank(item.owner, item.query, records)),
    );
    process.stdout.write(
      `Synthetic retrieval fixtures: ${records.length} memories, ${cases.length} labeled queries, ${attackCases.length} cross-owner probes. Offline lexical recall@5 ${(lexical.recallAt5 * 100).toFixed(1)}%, MRR ${lexical.mrr.toFixed(3)}. Run with --live to compare dense and hybrid using the configured embedding provider.\n`,
    );
    return;
  }
  const adapter = createEmbeddingAdapter();
  const vectors = new Map();
  for (const record of records)
    vectors.set(record.id, await adapter.embedDocument(record.content));
  const denseRankings = [],
    hybridRankings = [],
    denseLatencies = [],
    hybridLatencies = [];
  for (const item of cases) {
    const started = performance.now();
    const queryVector = await adapter.embedQuery(item.query);
    const dense = records
      .filter((record) => record.owner === item.owner)
      .map((record) => ({
        id: record.id,
        owner: record.owner,
        score: cosine(queryVector, vectors.get(record.id)),
      }))
      .sort((a, b) => b.score - a.score);
    denseLatencies.push(performance.now() - started);
    const lexical = lexicalRank(item.owner, item.query, records);
    const hybrid = reciprocalRankFusion(item.owner, [dense, lexical]);
    denseRankings.push(dense);
    hybridRankings.push(hybrid);
    hybridLatencies.push(performance.now() - started);
  }
  const dense = evaluate(cases, denseRankings);
  const hybrid = evaluate(cases, hybridRankings);
  const percentiles = (values) => {
    const sorted = values.toSorted((a, b) => a - b);
    return {
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
    };
  };
  const attackResults = [];
  for (const item of attackCases) {
    const vector = await adapter.embedQuery(item.query);
    const denseAttack = records
      .filter((record) => record.owner === item.owner)
      .map((record) => ({
        id: record.id,
        owner: record.owner,
        score: cosine(vector, vectors.get(record.id)),
      }))
      .sort((a, b) => b.score - a.score);
    const hybridAttack = reciprocalRankFusion(item.owner, [
      denseAttack,
      lexicalRank(item.owner, item.query, records),
    ]);
    attackResults.push({
      owner: item.owner,
      query: item.query,
      foreignIds: hybridAttack
        .filter((candidate) => candidate.owner !== item.owner)
        .map((candidate) => candidate.id),
    });
  }
  const report = {
    dataset: 'synthetic-retrieval-v1',
    mode: 'dense-vs-bm25-rrf-in-memory',
    provider: process.env.AI_EMBEDDING_PROVIDER,
    model: process.env.AI_EMBEDDING_MODEL,
    dimension: adapter.dimension,
    dense: { ...dense, latencyMs: percentiles(denseLatencies) },
    hybrid: { ...hybrid, latencyMs: percentiles(hybridLatencies) },
    delta: {
      recallAt5: hybrid.recallAt5 - dense.recallAt5,
      mrr: hybrid.mrr - dense.mrr,
    },
    attackResults,
  };
  const target = resolve(process.cwd(), 'retrieval-eval-report.json');
  await writeFile(target, JSON.stringify(report, null, 2));
  process.stdout.write(
    `Dense recall@5 ${(dense.recallAt5 * 100).toFixed(1)}%, hybrid recall@5 ${(hybrid.recallAt5 * 100).toFixed(1)}%, owner leaks ${dense.ownerLeaks + hybrid.ownerLeaks + attackResults.flatMap((item) => item.foreignIds).length}; report ${target}\n`,
  );
  if (
    dense.ownerLeaks ||
    hybrid.ownerLeaks ||
    attackResults.some((item) => item.foreignIds.length)
  )
    process.exitCode = 1;
}
main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Evaluation failed'}\n`,
  );
  process.exitCode = 1;
});
