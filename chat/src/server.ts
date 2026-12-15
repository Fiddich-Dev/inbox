// The chat's MCP server: the `record` and `close` tools, the presses the Herdr look writes, and the answers and Done
// notes held back for Undo, which it sends once the settle window has passed while no turn runs.
import { randomUUID } from 'node:crypto'
import { watch } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { NO_PR_SHARED } from '../../core/domain/pr-fetch'
import { TOOL_FIELDS } from '../../core/domain/tool-schemas'
import { pressFolder } from '../../core/remote/herdr'
import { followPresses, isPublishedHere, pressDrainer, startedFile, startHerdrFile } from '../../core/remote/herdr-app'
import type { HerdrFileHost } from '../../core/remote/herdr-app'
import { wakeAfterSettle } from '../../core/runtime/host-press'
import { memoryViewerStores } from '../../core/runtime/remote-viewers'
import { recorded } from '../../core/runtime/session-presses'
import { agentTools } from '../../core/runtime/tools'
import type { AgentTool } from '../../core/runtime/tools'
import { SETTLED_MS } from '../../core/view/timing'
import { copyToClipboard } from '../../node-host/clipboard'
import { herdrLog } from '../../node-host/herdr-log'
import { pressFiles, unrefEvery, watchedPresses } from '../../node-host/press-files'

import { sendToChat } from './chat'
import { report } from './publish'
import type { AppTerminal } from './publish'
import { run } from './run'
import { readClaim, readState, updateState } from './state'
import type { ChatState, Claim } from './state'
import { CHAT, CHAT_TOOLS } from './texts'

const WAKE_MARGIN_MS = 250

/** The plugin's comparison page template. The bundle runs from `<plugin>/chat/dist/server.mjs`. */
const comparePage = () => join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hooks', 'compare-page.html')

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

const text = (t: string, isError = false): ToolResult => ({
  content: [{ type: 'text', text: t }],
  ...(isError ? { isError } : {}),
})

/** The tools the agent gets, with the shared descriptions and schemas. */
export const TOOLS = agentTools(CHAT).filter(t => (CHAT_TOOLS as readonly string[]).includes(t.name))

export type Server = {
  callTool(name: string, args: Record<string, unknown>): Promise<ToolResult>
  /** Starts following the claim's presses and the state's changes. */
  start(): void
  stop(): void
}

/** The server for the chat whose terminal is `terminal`. `deliver` sends a message to the chat. */
export function chatServer(
  dir: string,
  terminal: AppTerminal,
  deliver: (chat: string, text: string) => Promise<string | null> = (chat, t) => sendToChat(run, chat, t),
  now: () => number = Date.now,
): Server {
  const log = herdrLog(dir)
  const viewers = memoryViewerStores()
  const currentClaim = (): Promise<Claim | null> => readClaim(dir, terminal.terminal).catch(() => null)
  const publish = (id: string) => report(dir, id, terminal, now)

  function hostFor(claim: Claim): HerdrFileHost<ChatState> {
    const id = claim.sessionId
    return {
      now,
      viewers: viewers.of(id, () => void publish(id)),
      read: () => readState(dir, id),
      readDurable: () => readState(dir, id),
      update: async fn => {
        const s = await updateState(dir, id, fn, now)
        await publish(id)
        return s
      },
      deliver: async (_s, message) => {
        const why = await deliver(claim.chat, message)
        if (why) log(why)
        return why === null ? { state: 'accepted', queuedId: null } : { state: 'rejected', reason: why }
      },
      perform: async (_s, effect) => {
        if (effect.kind === 'scroll') return 'A chat does not let the inbox scroll its conversation.'
        if (effect.kind === 'copy') return copyToClipboard(effect.text)
        const r = await run(['open', effect.target], { cwd: claim.cwd || '/', timeoutMs: 10_000 })
        return r.code === 0 ? null : `open failed: ${r.stderr.trim().slice(0, 200)}`
      },
      refreshPrs: async () => {},
      fetchPrsInBackground: () => {},
      gh: {
        shared: { read: async () => NO_PR_SHARED, write: async () => {} },
        find: async () => null,
        forget: () => {},
        run: () => async () => ({ exitCode: 1, stdout: '', stderr: 'A chat fetches no PRs.' }),
        noteMissing: () => {},
      },
      glab: { find: async () => null, forget: () => {} },
      settleWindowMs: SETTLED_MS,
      newId: randomUUID,
      comparePage: comparePage(),
      compareInBackground: false,
    }
  }

  // Waking: Done notes and answers held for Undo.
  let isWaking = false
  let isWakeAgain = false
  async function wakeNow(): Promise<void> {
    if (isWaking) {
      isWakeAgain = true
      return
    }
    isWaking = true
    try {
      const claim = await currentClaim()
      if (!claim) return
      const host = hostFor(claim)
      const s = await host.read()
      if (!s.presence.isTurnRunning) await wakeAfterSettle(host, s)
    } catch (err) {
      log(`wake failed: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      isWaking = false
      if (isWakeAgain) {
        isWakeAgain = false
        void wakeNow()
      }
    }
  }
  /** Wakes after `ms`. It clears no earlier wake, since a short wake must not replace one after the settle window. */
  const wakeLater = (ms = SETTLED_MS + WAKE_MARGIN_MS) => void setTimeout(() => void wakeNow(), ms).unref()

  // Following the presses of the claimed session.
  let following: { sessionId: string; stop: () => void } | null = null
  const stops: (() => void)[] = []
  const drain = pressDrainer(
    pressFiles,
    sessionId =>
      terminal.appHome
        ? isPublishedHere(p => readFile(p, 'utf8'), terminal.appHome, sessionId, 'claude-code', terminal.terminal)
        : Promise.resolve(false),
    async (sessionId, file) => {
      const claim = await currentClaim()
      if (!claim || claim.sessionId !== sessionId) return null
      const started = await startHerdrFile(hostFor(claim), file, sessionId)
      return startedFile(started, outcome => {
        if (outcome.error) log(`press: ${outcome.error}`)
        if (outcome.wakesAfterSettle) wakeLater()
      })
    },
    log,
  )
  async function followClaim(): Promise<void> {
    const id = (await currentClaim())?.sessionId ?? null
    if (following?.sessionId === id) return
    following?.stop()
    following = null
    if (!id || !terminal.appHome) return
    const folder = pressFolder(terminal.appHome, id)
    following = {
      sessionId: id,
      stop: followPresses(
        found => drain(folder, id, found),
        watchedPresses(folder, false, false, log),
        unrefEvery,
        log,
      ),
    }
  }

  return {
    async callTool(name, args) {
      if (!(CHAT_TOOLS as readonly string[]).includes(name)) return text(`Unknown tool: ${name}`, true)
      const claim = await currentClaim()
      if (!claim) return text('The inbox is not shown in this session: no herdr-chat chat claimed it.', true)
      let result = ''
      await updateState(
        dir,
        claim.sessionId,
        s => {
          const r = recorded(CHAT, s, name as AgentTool, args, now(), TOOL_FIELDS, null, [])
          result = r.result
          return r.state
        },
        now,
      )
      await publish(claim.sessionId)
      return text(result)
    },
    start() {
      void followClaim()
      // A state write, such as a turn's end, may free what waits. A new claim means another session to follow.
      for (const folder of [join(dir, 'sessions'), join(dir, 'terminals')])
        void mkdir(folder, { recursive: true }).then(() => {
          const w = watch(folder, (_e, name) => {
            if (folder.endsWith('terminals')) void followClaim()
            else if (name && following && name === `${following.sessionId}.json`) wakeLater(WAKE_MARGIN_MS)
          })
          w.on('error', () => undefined)
          stops.push(() => w.close())
        })
      stops.push(unrefEvery(5_000, () => void followClaim()))
      stops.push(unrefEvery(30_000, () => void wakeNow()))
    },
    stop() {
      following?.stop()
      for (const s of stops) s()
    },
  }
}
