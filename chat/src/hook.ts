// Claude Code's command hooks in a herdr-chat chat: SessionStart, UserPromptSubmit, Stop and SessionEnd.
// They run only in the chat's own Claude, and never call the inbox model.
import { herdrTarget } from '../../core/remote/herdr'
import {
  cleared,
  messageTyped,
  notePrompt,
  startContext,
  turnEnded,
  turnStarted,
} from '../../core/runtime/session-turns'
import { NO_TURN } from '../../core/view/session-files'

import type { ChatOf } from './chat'
import { report, reportEnded } from './publish'
import type { AppTerminal } from './publish'
import { readClaim, removeClaim, updateState, writeClaim } from './state'
import type { ChatState } from './state'
import { CHAT } from './texts'

export type HookInput = {
  hook_event_name: string
  session_id: string
  cwd?: string
  source?: string
  prompt?: string
}

type HookOutput = { hookSpecificOutput: { hookEventName: string; additionalContext: string } } | null

/**
 * A turn's end. The chat runs no inbox model to update the ledger, so the turn counts as applied. Otherwise the pane
 * would read "checking" for good, and a press whose message arrived would not settle.
 */
function endedTurn(s: ChatState, at: number): ChatState {
  const ended = turnEnded({ ...s, turn: NO_TURN }, at)
  return {
    ...ended,
    presence: { ...ended.presence, turnsApplied: Math.max(ended.presence.turnsApplied, ended.presence.turnsStarted) },
    overviewTurn: Math.max(ended.overviewTurn, ended.presence.turnsStarted),
  }
}

const context = (event: string, text: string | null): HookOutput =>
  text ? { hookSpecificOutput: { hookEventName: event, additionalContext: text } } : null

/** Handles one hook for the chat `chat`. `dir` is the state folder. */
export async function handleHook(
  input: HookInput,
  env: NodeJS.ProcessEnv,
  chat: ChatOf,
  dir: string,
  now: () => number = Date.now,
): Promise<HookOutput> {
  const target = herdrTarget({ ...env, HERDR_PANE_ID: '', HC_TERMINAL_ID: chat.terminal })
  const id = input.session_id
  if (target?.kind !== 'terminal' || !id) return null
  const terminal: AppTerminal = target
  const update = (fn: (s: ChatState) => ChatState) => updateState(dir, id, fn, now)

  /** Makes this session the one the terminal runs. False when it already was. */
  const claim = async () => {
    const before = await readClaim(dir, terminal.terminal).catch(() => null)
    if (before?.sessionId === id) return false
    if (before) await reportEnded(dir, before.sessionId, terminal)
    await writeClaim(dir, terminal.terminal, { sessionId: id, chat: chat.chat, cwd: input.cwd ?? '', at: now() })
    return true
  }

  switch (input.hook_event_name) {
    case 'SessionStart': {
      await claim()
      const s = await update(s => {
        const base = input.source === 'clear' ? cleared(s) : s
        // A turn a stop cut off counts as ended.
        const settled = base.presence.isTurnRunning ? endedTurn(base, now()) : base
        return { ...settled, root: input.cwd ?? settled.root, herdrReportKey: null }
      })
      await report(dir, id, terminal, now)
      return context('SessionStart', startContext(CHAT, s, input.source))
    }
    case 'UserPromptSubmit': {
      // A chat that loaded the plugin after its start, as an install or a reload does, ran no SessionStart for it. Its
      // first prompt claims the terminal and brings the guidance.
      const isNew = await claim()
      let notes: string[] = []
      const s = await update(s => {
        const r = notePrompt(CHAT, s, input.prompt ?? '', true)
        notes = r.notes
        const started = turnStarted(r.state, now())
        // A message no press sent is one the person typed.
        return r.sentBy === null ? messageTyped(started, now()) : started
      })
      await report(dir, id, terminal, now)
      const start = isNew ? startContext(CHAT, s, undefined) : null
      return context('UserPromptSubmit', [start, ...notes].filter(Boolean).join('\n\n'))
    }
    case 'Stop': {
      await update(s => endedTurn(s, now()))
      await report(dir, id, terminal, now)
      return null
    }
    case 'SessionEnd': {
      await reportEnded(dir, id, terminal)
      const held = await readClaim(dir, terminal.terminal).catch(() => null)
      if (held?.sessionId === id) await removeClaim(dir, terminal.terminal)
      return null
    }
  }
  return null
}
