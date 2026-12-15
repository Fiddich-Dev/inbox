// The names a Claude chat reads for the inbox. A plugin MCP server's tools are named
// `mcp__plugin_<plugin>_<server>__<tool>`, so the plugin `inbox` and its server `chat` give `mcp__plugin_inbox_chat__*`.
// The mod answers every call to `mcp__inbox__*` in the same process, so the chat's tools must not take those names.
import { CLAUDE_CODE } from '../../core/domain/model-text'
import type { Host } from '../../core/domain/model-text'

/** The plugin's MCP server name in `.mcp.json`. */
const SERVER = 'chat'

export const CHAT: Host = {
  ...CLAUDE_CODE,
  surface: 'the inbox pane beside this chat in Herdr',
  band: null,
  findingsIn: 'the Finds tab of the inbox pane',
  prsIn: 'the PRs tab of the inbox pane',
  recordTool: `mcp__plugin_inbox_${SERVER}__record`,
  closeTool: `mcp__plugin_inbox_${SERVER}__close`,
  intro:
    "The inbox plugin shows the user what waits on them: your open questions and the tasks only they can do, and your findings, in the inbox pane beside this chat in Herdr. The pane's buttons send the user's answer to you as their next message.",
}

/** The tools a chat gets. It runs no inbox model, so it has no PR order and no `order_prs`. */
export const CHAT_TOOLS = ['record', 'close'] as const
