// Publishes the session to the file the Herdr look reads, and labels the chat's terminal with `inbox.session` and the
// other inbox labels.
import manifest from '../../.claude-plugin/plugin.json'
import { CLEARED_TOKENS, herdrReportKey, herdrTokens } from '../../core/remote/herdr'
import type { HerdrTarget } from '../../core/remote/herdr'
import { publishedSession, unpublishSession } from '../../core/remote/herdr-app'
import { sessionView } from '../../core/view/session-view'
import { SETTLED_MS } from '../../core/view/timing'
import { nodePublishFiles } from '../../node-host/atomic-write'
import { herdrLog } from '../../node-host/herdr-log'
import { withLock } from '../../node-host/lock'

import { run } from './run'
import { readState, statePath, updateState } from './state'
import { CHAT } from './texts'

export type AppTerminal = Extract<HerdrTarget, { kind: 'terminal' }>

export const VERSION: string = manifest.version

const HC_TIMEOUT_MS = 5000

async function label(target: AppTerminal, command: string[], log: (text: string) => void): Promise<boolean> {
  for (const hc of target.hc) {
    const r = await run([hc, ...command.slice(1)], { cwd: '/', timeoutMs: HC_TIMEOUT_MS })
    if (r.code === -1) continue
    if (r.code !== 0) log(`hc label failed (${r.code}): ${r.stderr.trim().slice(0, 200)}`)
    return r.code === 0
  }
  log('hc label failed: no hc started')
  return false
}

/** Publishes the saved state and sets the labels. A session's reports run one at a time, under a lock. */
export async function report(dir: string, sessionId: string, target: AppTerminal, now = Date.now): Promise<void> {
  const log = herdrLog(dir)
  await withLock(`${statePath(dir, sessionId)}.herdr`, async () => {
    const s = await readState(dir, sessionId)
    const at = now()
    const isPublished = await publishedSession(
      nodePublishFiles,
      target.appHome,
      {
        host: 'claude-code',
        agent: CHAT.agent,
        sessionId,
        terminal: target.terminal,
        writtenAt: at,
        ...(s.root.startsWith('/') ? { projectFolder: s.root } : {}),
        version: VERSION,
      },
      s,
      log,
    )
    const tokens = herdrTokens(s.ledger, s.stop, sessionView(s, at, SETTLED_MS), [])
    const key = herdrReportKey({ target, tokens, session: isPublished ? sessionId : null })
    if (key === s.herdrReportKey) return
    // The key is the `hc label` command lines the report sends, joined by newlines.
    if (!(await label(target, key.split('\n'), log))) return
    await updateState(dir, sessionId, saved => ({ ...saved, herdrReportKey: key }), now)
  }).catch(err => log(`report failed: ${err instanceof Error ? err.message : String(err)}`))
}

/** When the session ended or the terminal went on with another: removes its files and clears the labels. */
export async function reportEnded(dir: string, sessionId: string, target: AppTerminal): Promise<void> {
  const log = herdrLog(dir)
  if (target.appHome) await unpublishSession(nodePublishFiles, target.appHome, sessionId).catch(() => undefined)
  const key = herdrReportKey({ target, tokens: CLEARED_TOKENS, session: null })
  await label(target, key.split('\n'), log)
  await updateState(dir, sessionId, s => (s.herdrReportKey === null ? s : { ...s, herdrReportKey: null })).catch(
    () => undefined,
  )
}
