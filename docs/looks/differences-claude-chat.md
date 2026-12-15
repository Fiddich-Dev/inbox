# Differences on purpose: the Claude chat host

Part of [the look map](../looks.md#claude-chat).

The Claude chat host runs the inbox for a herdr-chat chat whose Claude runs with `-p` and stream-json. It is a light host: the agent's `record` and `close` calls and the person's presses work as in the terminal, and nothing else. It runs no inbox model, and only the Herdr look draws it. This table compares it with the terminal.

| Feature | Chat | Why | Where |
| --- | --- | --- | --- |
| `catch-up`, `failed-update-recovery`, `ledger-behind-state`, `exchange-trigger`, `fork-ledger` | None. | A chat runs no inbox model, so it has no ledger update, catch-up or Status call. | `chat/src` |
| `status-tab`, `status-children`, `child-names`, `status-failed-warning`, `status-stale-line`, `asks-holds-up-line`, `status-mid-turn-refresh`, `status-call-records`, `status-view-ask`, `status-goal`, `status-done-fold`, `status-named-fold`, `status-parent-fold`, `status-faint-text`, `status-idle-age`, `suggested-goal`, `running-marks`, `seen-on-screen` | None. | A chat runs no Status call, so its Status tab stays empty. | `chat/src` |
| `pr-link-from-output`, `pr-arrivals`, `prs-empty-hint`, `gh-signed-out-notice`, `gitlab-mrs`, `pr-order`, `pr-rank-again`, `clear-merged-and-closed-prs`, `pr-closed-list`, `pr-check-rerun`, `pr-fetch-notice`, `named-pr-link` | None. | A chat fetches no PRs, so it has no PRs tab. | `chat/src` |
| `tool-output-urls`, `ran-call-activity`, `ran-call-delegates`, `tool-result-line`, `dialog-outcome`, `dialog-answer`, `dialog-answer-closes-copy`, `dialog-descriptions`, `open-dialog-asks`, `host-task-list`, `delegate-asks` | None. | The chat's hooks read no tool calls, so the inbox sees none of the agent's activity. | `chat/src` |
| `remote-typed-reply-admission`, `remote-draft-retention` | None. | The chat keeps no command log, so it runs no remote command. | `chat/src` |
| `remote-resume` | None. | The chat reads no stop, so no row offers Resume. | `chat/src` |
| `band-and-stop-rows` | None. | herdr-chat draws its own chat, so there is no band, and the chat reads no stop. | `chat/src` |
| `stopped-session-send` | None. | The chat reads no stop, so it holds no message for one. | `chat/src` |
| `codex-desktop-companion` | None. | This connection uses Codex chat storage and its MCP host. This host publishes through Herdr instead. | `chat/src` |
| `hooks-need-trust` | None. | Claude Code asks no one to trust a plugin's hooks, so no hook stops running for want of trust. | `chat/src` |
| `compare-in-background` | None. | A chat starts no background agent, so a Compare press asks the chat's own agent to build the page. | `chat/src` |
| `herdr-open` | Different. | The chat opens no pane itself. The person opens the inbox pane beside the chat in Herdr. | `chat/src` |
| `herdr-install` | None. | The chat installs and updates no Herdr mod. A terminal session's mod keeps it current. | `chat/src` |
| `session-summary`, `scoped-inbox` | None. | The chat writes no session summary, so a scoped inbox does not list it. | `chat/src` |
| `record-earlier-answers` | None. | The chat keeps no question history, so a record answer names no earlier answers. | `chat/src` |
| `show-explanation` | None. | herdr-chat draws the conversation, so the inbox cannot scroll it. | `chat/src` |
