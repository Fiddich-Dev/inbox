// The MCP server's entry: `node chat/dist/server.mjs`, over stdio. Claude Code starts the plugin's servers in every
// session. Outside a herdr-chat chat's own Claude it lists no tools, so a terminal session, where the mod gives the
// agent `mcp__inbox__record` and `mcp__inbox__close`, gets no second pair.
import { createInterface } from 'node:readline'

import { herdrTarget } from '../../core/remote/herdr'

import { chatOf, processCalls } from './chat'
import { VERSION } from './publish'
import { run } from './run'
import { chatServer, TOOLS } from './server'
import type { Server } from './server'
import { dataDir } from './state'

type Request = { jsonrpc: '2.0'; id?: number | string; method: string; params?: Record<string, unknown> }

const send = (msg: unknown) => process.stdout.write(`${JSON.stringify(msg)}\n`)

/** The server when this is a chat's own Claude, found once, before the first answer. */
const server: Promise<Server | null> = chatOf(process.env, process.ppid, processCalls(run)).then(
  chat => {
    if (!chat) return null
    const target = herdrTarget({ ...process.env, HERDR_PANE_ID: '', HC_TERMINAL_ID: chat.terminal })
    if (target?.kind !== 'terminal') return null
    const s = chatServer(dataDir(), target)
    s.start()
    return s
  },
  () => null,
)

async function handle(req: Request): Promise<void> {
  const reply = (result: unknown) => req.id !== undefined && send({ jsonrpc: '2.0', id: req.id, result })
  switch (req.method) {
    case 'initialize':
      await server
      return void reply({
        protocolVersion: (req.params?.protocolVersion as string) ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'inbox-chat', version: VERSION },
      })
    case 'ping':
      return void reply({})
    case 'tools/list':
      return void reply({ tools: (await server) ? TOOLS : [] })
    case 'tools/call': {
      const s = await server
      const name = String(req.params?.name ?? '')
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>
      if (!s) return void reply({ content: [{ type: 'text', text: 'The inbox runs no tools here.' }], isError: true })
      try {
        return void reply(await s.callTool(name, args))
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err)
        return void reply({ content: [{ type: 'text', text: `The inbox could not save this: ${why}` }], isError: true })
      }
    }
    default:
      if (req.id !== undefined && !req.method.startsWith('notifications/'))
        send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } })
  }
}

const pending = new Set<Promise<void>>()
const lines = createInterface({ input: process.stdin })
lines.on('line', line => {
  if (!line.trim()) return
  let req: Request
  try {
    req = JSON.parse(line) as Request
  } catch {
    return
  }
  const job = handle(req).finally(() => pending.delete(job))
  pending.add(job)
})
lines.on('close', () => {
  void server.then(s => s?.stop())
  void Promise.allSettled([...pending]).then(() => process.exit(0))
})
