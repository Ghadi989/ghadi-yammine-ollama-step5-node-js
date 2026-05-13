import type { Stmts, RankedChunk } from '../types.js'
import { getEmbedding } from './indexer.js'

const MIN_SIMILARITY = 0.65

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export async function retrieve(stmts: Stmts, query: string, k = 4): Promise<RankedChunk[]> {
  const queryEmbedding = await getEmbedding(query)
  const chunks = stmts.getAllChunks.all()

  return chunks
    .map(chunk => {
      const embedding = JSON.parse(chunk.embedding) as number[]
      const similarity = cosineSimilarity(queryEmbedding, embedding)
      return { ...chunk, similarity }
    })
    .filter(c => c.similarity >= MIN_SIMILARITY)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, k)
}
