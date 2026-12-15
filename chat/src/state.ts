// One chat session's inbox state. The hook processes and the MCP server share it, so it is read and written under a
// file lock.
import { readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { checkVersion, SESSION_VERSION } from '../../core/domain/session-version'
import { pruned } from '../../core/runtime/session-presses'
import { emptySession, missingAsNull, sessionFile, upgradeSession } from '../../core/view/session-files'
import type { SavedSession } from '../../core/view/session-files'
import { atomicWritePrivateFile } from '../../node-host/atomic-write'
import { tryWithLock, withLock } from '../../node-host/lock'
import type { Session } from '../../types'

export type ChatState = Session & {
  version: typeof SESSION_VERSION
  sessionId: string
  /** The folder the session started in. */
  root: string
  /** The key of the last label report Herdr took, so the same report is not sent again. */
  herdrReportKey: string | null
}

/** The state folder. `INBOX_CHAT_DIR` overrides it. */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.INBOX_CHAT_DIR) return env.INBOX_CHAT_DIR
  const state = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state')
  return join(state, 'inbox', 'claude-chat')
}

export function statePath(dir: string, sessionId: string): string {
  return join(dir, 'sessions', sessionFile(sessionId))
}

function emptyState(sessionId: string): ChatState {
  return { version: SESSION_VERSION, sessionId, root: '', herdrReportKey: null, ...emptySession() }
}

type Saved = SavedSession & Partial<Pick<ChatState, 'version' | 'sessionId' | 'root' | 'herdrReportKey'>>

function upgraded(saved: Saved, sessionId: string): ChatState {
  checkVersion(saved)
  return {
    version: SESSION_VERSION,
    sessionId,
    root: saved.root ?? '',
    herdrReportKey: saved.herdrReportKey ?? null,
    ...upgradeSession(saved),
  }
}

export async function readState(dir: string, sessionId: string): Promise<ChatState> {
  const text = await readFile(statePath(dir, sessionId), 'utf8').catch(missingAsNull)
  return text === null ? emptyState(sessionId) : upgraded(JSON.parse(text), sessionId)
}

/** Changes the state under its lock. Writes nothing when the change returns the state it got. */
export async function updateState(
  dir: string,
  sessionId: string,
  change: (s: ChatState) => ChatState | Promise<ChatState>,
  now: () => number = Date.now,
): Promise<ChatState> {
  const path = statePath(dir, sessionId)
  return withLock(`${path}.lock`, async () => {
    const current = await readState(dir, sessionId)
    const changed = await change(current)
    if (changed === current) return current
    const next = pruned(changed, now())
    await atomicWritePrivateFile(path, JSON.stringify(next))
    return next
  })
}

/** Runs `fn` unless another process holds the session's run lock. */
export function exclusiveRun<T>(dir: string, sessionId: string, fn: () => Promise<T>) {
  return tryWithLock(`${statePath(dir, sessionId)}.run`, fn)
}

/** The session a chat's terminal runs now. The SessionStart hook writes it and the MCP server reads it. */
export type Claim = { sessionId: string; chat: string; cwd: string; at: number }

function claimPath(dir: string, terminal: string): string {
  if (!/^[\w.-]+$/.test(terminal)) throw new Error(`unsafe terminal id: ${terminal}`)
  return join(dir, 'terminals', `${terminal}.json`)
}

export async function readClaim(dir: string, terminal: string): Promise<Claim | null> {
  const text = await readFile(claimPath(dir, terminal), 'utf8').catch(missingAsNull)
  return text === null ? null : (JSON.parse(text) as Claim)
}

export async function writeClaim(dir: string, terminal: string, claim: Claim): Promise<void> {
  await atomicWritePrivateFile(claimPath(dir, terminal), JSON.stringify(claim))
}

export async function removeClaim(dir: string, terminal: string): Promise<void> {
  await rm(claimPath(dir, terminal), { force: true })
}
