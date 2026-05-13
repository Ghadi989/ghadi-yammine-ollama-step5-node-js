# Step 5 — RAG (Retrieval-Augmented Generation)

The LLM answers questions from local Markdown documents using vector embeddings.

---

## Prerequisites

- Node.js >= 24.0.0
- Ollama running locally

```powershell
# Pull required models
ollama pull llama3.2
ollama pull nomic-embed-text
```

---

## Install & Run

```powershell
npm install
npm run dev
```

On startup, the server automatically indexes all `.md` files in `docs/` if the database is empty.

---

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start with auto-reload (TypeScript via tsx) |
| `npm run typecheck` | Check types without compiling |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm run start:dist` | Run compiled output |

---

## Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/health` | Health check |
| POST | `/chat` | Simple one-shot chat (no RAG) |
| POST | `/chat/stream` | Streaming chat via SSE (no RAG) |
| POST | `/chat/agent` | Agentic loop with tools (weather, calculator, datetime, file) |
| POST | `/chat/rag` | RAG chat — answers from docs only (SSE) |
| POST | `/rag/search` | Raw semantic search over indexed chunks |
| POST | `/rag/reindex` | Re-scan and re-embed all `docs/*.md` |
| POST | `/conversations` | Create a persistent conversation |
| GET | `/conversations` | List all conversations |
| GET | `/conversations/:id` | Get conversation with messages |
| DELETE | `/conversations/:id` | Delete conversation |
| POST | `/conversations/:id/messages` | Send message in a conversation (SSE) |

---

## Usage Examples (PowerShell)

### Health check
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/health"
```

### RAG chat — ask something covered in the docs
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/chat/rag" `
  -Method POST -ContentType "application/json" `
  -Body '{"message": "Quand Node.js a-t-il ete cree ?"}' `
  -TimeoutSec 60
```

The response is an SSE stream. The first event contains the sources used:
```
data: {"type":"sources","sources":[{"source":"node-history.md","section":"Origins","similarity":0.87}]}
data: {"type":"token","value":"Node.js a été créé..."}
data: {"type":"done"}
```

### RAG chat — out-of-scope question (should refuse)
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/chat/rag" `
  -Method POST -ContentType "application/json" `
  -Body '{"message": "Qui a invente Python ?"}' `
  -TimeoutSec 60
```

### Semantic search (raw chunks + similarity scores)
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/rag/search" `
  -Method POST -ContentType "application/json" `
  -Body '{"query": "histoire de Node.js", "k": 3}'
```

### Force reindex
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/rag/reindex" `
  -Method POST -ContentType "application/json" `
  -Body '{}'
```

### Add your own document
```powershell
# 1. Create a Markdown file in docs/
Set-Content "docs\mon-sujet.md" "# Mon sujet`n`nContenu de mon document..."

# 2. Reindex
Invoke-RestMethod -Uri "http://localhost:3000/rag/reindex" `
  -Method POST -ContentType "application/json" -Body '{}'

# 3. Query it
Invoke-RestMethod -Uri "http://localhost:3000/chat/rag" `
  -Method POST -ContentType "application/json" `
  -Body '{"message": "Que dit le document sur mon sujet ?"}' `
  -TimeoutSec 60
```

### Agent with tools
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/chat/agent" `
  -Method POST -ContentType "application/json" `
  -Body '{"message": "Quel temps fait-il a Paris ?"}' `
  -TimeoutSec 60
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `OLLAMA_URL` | `http://localhost:11434` | Ollama API URL |
| `OLLAMA_MODEL` | `llama3.2` | Chat model |
| `EMBED_MODEL` | `nomic-embed-text` | Embedding model |
| `DB_PATH` | `./data.db` | SQLite database path |
| `LOG_LEVEL` | `info` | Pino log level |
| `NODE_ENV` | — | Set to `production` to disable colored logs |

---

## How RAG Works

```
1. INDEXING (at startup or /rag/reindex)
   docs/*.md → split into ~500-token chunks → embed via nomic-embed-text → store in SQLite

2. RETRIEVAL (on each /chat/rag request)
   user question → embed → cosine similarity vs all chunks → top K (threshold: 0.65)

3. GENERATION
   relevant chunks injected into system prompt → llama3.2 answers citing [source§section]
```

---

## Project Structure

```
src/
├── types.ts               shared TypeScript interfaces
├── server.ts              entry point
├── app.ts                 Fastify app factory
├── plugins/db.ts          SQLite setup + auto-indexing
├── rag/
│   ├── chunker.ts         Markdown → chunks
│   ├── indexer.ts         chunks → embeddings → SQLite
│   └── retriever.ts       cosine similarity search
├── routes/
│   ├── health.ts
│   ├── chat.ts            /chat and /chat/stream
│   ├── agent.ts           /chat/agent (tool loop)
│   ├── rag.ts             /chat/rag, /rag/search, /rag/reindex
│   └── conversations.ts   persistent multi-turn conversations
└── tools/registry.ts      tool definitions + implementations
docs/
├── fastify-guide.md
├── node-history.md
└── paris.md
```
