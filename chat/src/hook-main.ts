// The hook command's entry: `node chat/dist/hook.mjs`, with the hook's input on stdin. Outside a herdr-chat chat's own
// Claude it does nothing, so a terminal session, where the mod runs the inbox, gets nothing from it.
import { chatOf, processCalls } from './chat'
import { handleHook } from './hook'
import type { HookInput } from './hook'
import { run } from './run'
import { dataDir } from './state'

async function main() {
  const chat = await chatOf(process.env, process.ppid, processCalls(run))
  if (!chat) return
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  const out = await handleHook(JSON.parse(raw) as HookInput, process.env, chat, dataDir())
  if (out) process.stdout.write(JSON.stringify(out))
}

main().catch(() => process.exit(0))
