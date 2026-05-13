import type { Statement } from 'better-sqlite3'
import type BetterSqlite3 from 'better-sqlite3'

export interface ConversationRow {
  id: number
  title: string
  createdAt: string
}

export interface ConversationWithCount extends ConversationRow {
  messageCount: number
}

export interface MessageRow {
  id: number
  conversationId: number
  role: string
  content: string
  createdAt: string
}

export interface ChunkRow {
  id: number
  source: string
  section: string
  position: number
  content: string
  embedding: string
}

export interface Stmts {
  createConv: Statement<[string], ConversationRow>
  listConvs: Statement<[], ConversationWithCount>
  getConv: Statement<[number], ConversationRow>
  deleteConv: Statement<[number]>
  getMessages: Statement<[number], MessageRow>
  addMessage: Statement<[number, string, string], MessageRow>
  insertChunk: Statement<[string, string, number, string, string]>
  getAllChunks: Statement<[], ChunkRow>
  countChunks: Statement<[], { count: number }>
}

export interface Chunk {
  source: string
  section: string
  position: number
  content: string
}

export interface RankedChunk extends ChunkRow {
  similarity: number
}

export interface OllamaMessage {
  role: string
  content: string
  tool_calls?: OllamaToolCall[]
}

export interface OllamaToolCall {
  function: {
    name: string
    arguments: unknown
  }
}

export interface OllamaChunk {
  message?: {
    content?: string
    tool_calls?: OllamaToolCall[]
  }
  done?: boolean
}

declare module 'fastify' {
  interface FastifyInstance {
    db: BetterSqlite3.Database
    stmts: Stmts
  }
}
