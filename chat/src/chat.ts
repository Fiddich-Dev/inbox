// The herdr-chat side: which chat runs this Claude, and sending a message to it.
// herdr-chat starts its Claude with `-p` and stream-json, sets HERDR_CHAT_HOST=1 in its environment, and registers
// each chat in `<state dir>/chats/<chat>.json` with the host process's pid and its Herdr terminal.
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

import type { Run } from '../../core/domain/gh'

const home = (env: NodeJS.ProcessEnv) => env.HOME || homedir()

/** herdr-chat's state folder. */
function chatStateDir(env: NodeJS.ProcessEnv = process.env): string {
  const appHome = env.HERDR_APP_HOME || join(home(env), '.config', 'herdr-app')
  return join(appHome, 'data', 'herdr-chat')
}

/** The herdr-chat-host command. `HERDR_CHAT_HOST_BIN` overrides it. */
function chatHostBin(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.HERDR_CHAT_HOST_BIN || join(home(env), '.local', 'share', 'herdr-chat', 'current', 'bin', 'herdr-chat-host')
  )
}

/** A chat this process belongs to: herdr-chat's id for it and the Herdr terminal its host runs in. */
export type ChatOf = { chat: string; terminal: string }

type ChatRecord = { chat?: unknown; pid?: unknown; terminal?: unknown; provider?: unknown }

export type ProcessCalls = {
  /** The parent pid and the command name of a process, or null when it is gone. */
  parentOf: (pid: number) => Promise<{ ppid: number; command: string } | null>
  readChats: (dir: string) => Promise<ChatRecord[]>
}

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'fish'])

/**
 * The chat whose own Claude runs this process, or null. A Claude that a chat's agent starts itself, such as
 * `claude -p` in a shell call, inherits the chat's environment, so the environment alone does not tell. The chat's own
 * Claude is the child of the chat's host process: `startPid` is this process's parent, which is Claude for the MCP
 * server and Claude or the shell it ran the hook command in for a hook.
 */
export async function chatOf(env: NodeJS.ProcessEnv, startPid: number, calls: ProcessCalls): Promise<ChatOf | null> {
  const terminal = env.HC_TERMINAL_ID
  if (env.HERDR_CHAT_HOST !== '1' || !terminal) return null
  const first = await calls.parentOf(startPid)
  if (!first) return null
  const claude = SHELLS.has(basename(first.command).replace(/^-/, '')) ? first.ppid : startPid
  const parent = claude === startPid ? first : await calls.parentOf(claude)
  if (!parent) return null
  const chats = await calls.readChats(chatStateDir(env))
  const found = chats.find(c => c.pid === parent.ppid && c.terminal === terminal && c.provider === 'claude')
  return found && typeof found.chat === 'string' && /^[\w-]+$/.test(found.chat) ? { chat: found.chat, terminal } : null
}

function parsed(text: string): ChatRecord | null {
  try {
    return JSON.parse(text) as ChatRecord
  } catch {
    return null
  }
}

export function processCalls(run: Run): ProcessCalls {
  return {
    parentOf: async pid => {
      const r = await run(['ps', '-o', 'ppid=,comm=', '-p', String(pid)], { cwd: '/', timeoutMs: 5000 })
      const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(r.stdout)
      return r.code === 0 && m ? { ppid: Number(m[1]), command: m[2] ?? '' } : null
    },
    readChats: async dir => {
      const names = (await readdir(join(dir, 'chats')).catch(() => [])).filter(n => n.endsWith('.json'))
      const records = await Promise.all(
        names.map(n => readFile(join(dir, 'chats', n), 'utf8').then(parsed, () => null)),
      )
      return records.filter(r => r !== null)
    },
  }
}

/** Sends a message to the chat as if the person typed it. Returns why it failed, or null. */
export async function sendToChat(run: Run, chat: string, text: string, env: NodeJS.ProcessEnv = process.env) {
  const r = await run(
    [chatHostBin(env), 'send', '--chat', chat, '--state-dir', chatStateDir(env), '--mode', 'auto', text],
    { cwd: '/', timeoutMs: 20_000 },
  )
  return r.code === 0 ? null : `herdr-chat-host send failed (${r.code}): ${(r.stderr || r.stdout).trim().slice(0, 300)}`
}
