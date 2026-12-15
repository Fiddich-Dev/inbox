# Files: the Claude chat host

Part of [the look map](../looks.md#files).

The plugin's `.mcp.json` starts `chat/dist/server.mjs` and `hooks/hooks.json` runs `chat/dist/hook.mjs` in every Claude Code session. Both do nothing unless the session is a herdr-chat chat's own Claude, so a terminal or desktop session, where the mod runs the inbox, gets no second pair of tools and no second record.

| File | Role |
| --- | --- |
| `chat/src/chat.ts` | Claude chat host. `chatOf` finds the herdr-chat chat whose own Claude runs this process: `HERDR_CHAT_HOST=1`, a chat registered for `HC_TERMINAL_ID`, and that chat's host process as the parent of this process's Claude, so a `claude -p` the chat's agent starts finds none. `sendToChat` sends a press's message with `herdr-chat-host send`. |
| `chat/src/state.ts` | Claude chat host. One JSON file per session under `$XDG_STATE_HOME/inbox/claude-chat/`, under a file lock the hooks and the MCP server share, and the claim that tells the MCP server which session the chat's terminal runs. |
| `chat/src/publish.ts` | Claude chat host. Publishes the session for the Herdr look, as `claude-code`, and sets the terminal's inbox labels. |
| `chat/src/hook.ts` | Claude chat host. `handleHook`: SessionStart writes the claim and adds the guidance, UserPromptSubmit records the prompt and its notes, Stop ends the turn and counts it applied, since no inbox model runs, and SessionEnd unpublishes. |
| `chat/src/hook-main.ts` | Claude chat host. The hook command's entry. |
| `chat/src/server.ts` | Claude chat host. `chatServer`: the `record` and `close` tools, the presses the Herdr look writes, and the answers and Done notes held for Undo. `TOOLS` lists the tools. |
| `chat/src/server-main.ts` | Claude chat host. The MCP server's entry over stdio. Lists no tools outside a chat's own Claude. |
| `chat/src/run.ts` | Claude chat host. The shared `Run` over Node's `spawn`. |
| `chat/src/texts.ts` | Claude chat host. The `CHAT` host names, with the tool names `mcp__plugin_inbox_chat__record` and `mcp__plugin_inbox_chat__close`. |
