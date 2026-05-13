import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { OllamaChunk } from '../types.js'

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434'
const MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2'

const messageSchema = {
  $id: 'Message',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    conversationId: { type: 'integer' },
    role: { type: 'string' },
    content: { type: 'string' },
    createdAt: { type: 'string' }
  }
}

const conversationSchema = {
  $id: 'Conversation',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    title: { type: 'string' },
    createdAt: { type: 'string' },
    messageCount: { type: 'integer' }
  }
}

interface IdParams { id: number }
interface MessageBody { message: string }

export async function conversationsRoute(app: FastifyInstance): Promise<void> {
  app.addSchema(messageSchema)
  app.addSchema(conversationSchema)

  app.post('/conversations', {
    schema: { response: { 201: { $ref: 'Conversation#' } } }
  }, async (_request: FastifyRequest, reply: FastifyReply) => {
    const conv = app.stmts.createConv.get('Nouvelle conversation')
    return reply.status(201).send(conv)
  })

  app.get('/conversations', {
    schema: { response: { 200: { type: 'array', items: { $ref: 'Conversation#' } } } }
  }, async () => {
    return app.stmts.listConvs.all()
  })

  app.get('/conversations/:id', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            title: { type: 'string' },
            createdAt: { type: 'string' },
            messages: { type: 'array', items: { $ref: 'Message#' } }
          }
        }
      }
    }
  }, async (request: FastifyRequest<{ Params: IdParams }>, reply: FastifyReply) => {
    const conv = app.stmts.getConv.get(request.params.id)
    if (!conv) return reply.notFound(`Conversation ${request.params.id} introuvable`)
    const messages = app.stmts.getMessages.all(conv.id)
    return { ...conv, messages }
  })

  app.delete('/conversations/:id', {
    schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } }
  }, async (request: FastifyRequest<{ Params: IdParams }>, reply: FastifyReply) => {
    const result = app.stmts.deleteConv.run(request.params.id)
    if (result.changes === 0) return reply.notFound(`Conversation ${request.params.id} introuvable`)
    return reply.status(204).send()
  })

  app.post('/conversations/:id/messages', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
      body: {
        type: 'object',
        required: ['message'],
        properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
        additionalProperties: false
      }
    }
  }, async (request: FastifyRequest<{ Params: IdParams; Body: MessageBody }>, reply: FastifyReply) => {
    const convId = request.params.id
    const conv = app.stmts.getConv.get(convId)
    if (!conv) return reply.notFound(`Conversation ${convId} introuvable`)

    const { message } = request.body

    const history = app.stmts.getMessages.all(convId)
    if (history.length === 0) {
      app.db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(message.slice(0, 60), convId)
    }

    app.stmts.addMessage.get(convId, 'user', message)

    const updatedHistory = app.stmts.getMessages.all(convId)
    const ollamaMessages = updatedHistory.map(m => ({ role: m.role, content: m.content }))

    const controller = new AbortController()
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ model: MODEL, messages: ollamaMessages, stream: true })
    })

    if (!res.ok) {
      request.log.error({ status: res.status, body: await res.text() }, 'Ollama error')
      return reply.status(502).send({ error: 'Ollama request failed' })
    }

    request.raw.once('close', () => controller.abort())

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    })

    const sendEvent = (payload: object) => reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`)

    let fullResponse = ''
    try {
      for await (const chunk of res.body!) {
        const lines = Buffer.from(chunk as Uint8Array).toString('utf8').split('\n').filter(Boolean)
        for (const line of lines) {
          const parsed = JSON.parse(line) as OllamaChunk
          if (parsed.message?.content) {
            fullResponse += parsed.message.content
            sendEvent({ type: 'token', value: parsed.message.content })
          }
          if (parsed.done) {
            app.stmts.addMessage.get(convId, 'assistant', fullResponse)
            sendEvent({ type: 'done' })
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        request.log.error(err, 'Streaming error')
        sendEvent({ type: 'error', message: (err as Error).message })
      }
    } finally {
      reply.raw.end()
    }
  })
}
