# The inbox in herdr-chat chats

herdr-chat draws a chat for Claude Code in a Herdr app tab. It runs Claude as `claude -p --input-format stream-json --output-format stream-json`, and the inbox's mod does nothing under `-p`. This fork adds a second, light host for those chats in `chat/`. One plugin install covers both: a terminal session gets the mod as before, and a chat gets the chat host.

## Install

Install the plugin from this fork, at user scope:

```sh
claude plugin marketplace add Fiddich-Dev/inbox
claude plugin install inbox@inbox --scope user
```

The fork's marketplace has the same name as petekp's, `inbox`, so the plugin's id and its saved inbox state stay the same. To switch from petekp's install, first run `claude plugin uninstall inbox@inbox` and `claude plugin marketplace remove inbox`, then the two commands above. Then start a new chat, or Restart an open one. herdr-chat needs no settings for it.

## What a chat gets

- The agent gets `mcp__plugin_inbox_chat__record` and `mcp__plugin_inbox_chat__close`, and the inbox's guidance at the session's start.
- What it records shows in the inbox pane beside the chat. Open the pane with `herdr-app do pane.split '{"direction":"right","pane":"<the chat's pane>","mod":"inbox","props":{"beside":"<the chat's terminal>"}}'`, where `herdr-app ls` lists the chat tab's pane and terminal.
- The pane's buttons send the answer to the chat as the person's next message, through `herdr-chat-host send`. An answer waits out the Undo window first, as in the terminal.

## What a chat does not get

The chat host runs no inbox model, so it makes no model calls of its own.

- No ledger update after each reply, no catch-up and no Status call. The Status tab stays empty, and only what the agent records shows.
- No PRs tab and no `order_prs`. No activity lines from tool calls, and no rows for the agent's own dialogs.
- No stop rows, no Resume, no session summary for a scoped inbox, and no earlier answers in a `record` answer.

`core/domain/clients-claude-chat.ts` lists every feature, and [the differences table](looks/differences-claude-chat.md) gives the reasons.

## How it stays out of terminal sessions

Claude Code starts a plugin's MCP servers and command hooks in every session. Both chat parts first check that the session is a chat's own Claude: herdr-chat sets `HERDR_CHAT_HOST=1`, registers the chat with its host process's pid and terminal in `~/.config/herdr-app/data/herdr-chat/chats/`, and the chat's Claude is that host process's child. Anywhere else the hooks exit at once and the MCP server lists no tools, so a terminal session has only the mod's `mcp__inbox__*` tools and records once. A `claude -p` that a chat's agent starts in its shell inherits the chat's variables, but its parent is a shell, so it gets nothing either.

The chat's tools are not named `mcp__inbox__*`, because the mod answers every call by that name in the same process, even under `-p`, and would save it to its own store.

The chat host keeps its state in `$XDG_STATE_HOME/inbox/claude-chat/` (`~/.local/state/inbox/claude-chat/`), and logs to `herdr.log` there.
