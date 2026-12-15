import type { Client } from './client-features'

/** The Claude chat host: a herdr-chat chat whose Claude runs with `-p`, drawn only by the Herdr look. See chat/. */
export const CLAUDE_CHAT: Client = {
  support: {
    'codex-desktop-companion': {
      kind: 'unsupported',
      reason: 'This connection uses Codex chat storage and its MCP host. This host publishes through Herdr instead.',
    },
    'remote-typed-reply-admission': {
      kind: 'unsupported',
      reason: 'The chat keeps no command log, so it runs no remote command.',
    },
    'remote-draft-retention': {
      kind: 'unsupported',
      reason: 'The chat keeps no command log, so it runs no remote command.',
    },
    'catch-up': {
      kind: 'unsupported',
      reason: 'A chat runs no inbox model, so it has no ledger update, catch-up or Status call.',
    },
    'failed-update-recovery': {
      kind: 'unsupported',
      reason: 'A chat runs no inbox model, so it has no ledger update, catch-up or Status call.',
    },
    'ledger-behind-state': {
      kind: 'unsupported',
      reason: 'A chat runs no inbox model, so it has no ledger update, catch-up or Status call.',
    },
    'dialog-outcome': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'dialog-answer': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'dialog-answer-closes-copy': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'dialog-descriptions': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'open-dialog-asks': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'tool-output-urls': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'pr-link-from-output': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'pr-arrivals': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'prs-empty-hint': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'gh-signed-out-notice': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'gitlab-mrs': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'link-open-rule': { kind: 'full' },
    'fork-ledger': {
      kind: 'unsupported',
      reason: 'A chat runs no inbox model, so it has no ledger update, catch-up or Status call.',
    },
    'band-and-stop-rows': {
      kind: 'unsupported',
      reason: 'herdr-chat draws its own chat, so there is no band, and the chat reads no stop.',
    },
    'exchange-trigger': {
      kind: 'unsupported',
      reason: 'A chat runs no inbox model, so it has no ledger update, catch-up or Status call.',
    },
    'settle-window': { kind: 'full' },
    'fold-on-typed-message': { kind: 'full' },
    'fold-waits-for-list-use': { kind: 'full' },
    'version-label': { kind: 'full' },
    'status-tab': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'turn-working': { kind: 'full' },
    'host-task-list': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'hooks-need-trust': {
      kind: 'unsupported',
      reason: "Claude Code asks no one to trust a plugin's hooks, so no hook stops running for want of trust.",
    },
    'compare-in-background': {
      kind: 'unsupported',
      reason: "A chat starts no background agent, so a Compare press asks the chat's own agent to build the page.",
    },
    'compare-page': { kind: 'full' },
    'running-marks': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'title-tint': { kind: 'full' },
    'pending-answer-mark': { kind: 'full' },
    'tab-symbols': { kind: 'full' },
    'dim-pressed-button': { kind: 'full' },
    'herdr-sidebar': { kind: 'full' },
    'herdr-look': { kind: 'full' },
    'herdr-open': {
      kind: 'different',
      reason: 'The chat opens no pane itself. The person opens the inbox pane beside the chat in Herdr.',
    },
    'herdr-install': {
      kind: 'unsupported',
      reason: "The chat installs and updates no Herdr mod. A terminal session's mod keeps it current.",
    },
    'herdr-other-machines': { kind: 'full' },
    'status-children': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'child-names': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-failed-warning': {
      kind: 'unsupported',
      reason: 'A chat runs no Status call, so its Status tab stays empty.',
    },
    'status-stale-line': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'asks-holds-up-line': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'asks-tree': { kind: 'full' },
    'answers-side-by-side': { kind: 'full' },
    'asks-context-line': { kind: 'full' },
    'earlier-answers': { kind: 'full' },
    'status-mid-turn-refresh': {
      kind: 'unsupported',
      reason: 'A chat runs no Status call, so its Status tab stays empty.',
    },
    'ran-call-activity': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'ran-call-delegates': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'tool-result-line': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'status-call-records': {
      kind: 'unsupported',
      reason: 'A chat runs no Status call, so its Status tab stays empty.',
    },
    'pr-order': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'pr-rank-again': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'clear-merged-and-closed-prs': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'pr-closed-list': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'pr-check-rerun': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'pr-fetch-notice': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'help-page': { kind: 'full' },
    'status-view-ask': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-goal': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-done-fold': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-named-fold': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-parent-fold': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-faint-text': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'supporting-text': { kind: 'full' },
    'seen-on-screen': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'status-idle-age': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'question-back-stays-open': { kind: 'full' },
    'collapse-rows': { kind: 'full' },
    'fold-all': { kind: 'full' },
    'suggested-goal': { kind: 'unsupported', reason: 'A chat runs no Status call, so its Status tab stays empty.' },
    'show-explanation': {
      kind: 'unsupported',
      reason: 'herdr-chat draws the conversation, so the inbox cannot scroll it.',
    },
    'done-press-age': { kind: 'full' },
    'delegate-asks': {
      kind: 'unsupported',
      reason: "The chat's hooks read no tool calls, so the inbox sees none of the agent's activity.",
    },
    'record-earlier-answers': {
      kind: 'unsupported',
      reason: 'The chat keeps no question history, so a record answer names no earlier answers.',
    },
    'named-pr-link': { kind: 'unsupported', reason: 'A chat fetches no PRs, so it has no PRs tab.' },
    'session-summary': {
      kind: 'unsupported',
      reason: 'The chat writes no session summary, so a scoped inbox does not list it.',
    },
    'press-preconditions': { kind: 'full' },
    'task-results': { kind: 'full' },
    'stopped-session-send': { kind: 'unsupported', reason: 'The chat reads no stop, so it holds no message for one.' },
    'option-previews': { kind: 'full' },
    'remote-resume': { kind: 'unsupported', reason: 'The chat reads no stop, so no row offers Resume.' },
    'scoped-inbox': {
      kind: 'unsupported',
      reason: 'The chat writes no session summary, so a scoped inbox does not list it.',
    },
  },
}
