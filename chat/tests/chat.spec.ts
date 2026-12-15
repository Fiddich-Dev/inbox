import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chatOf } from '../src/chat'
import type { ProcessCalls } from '../src/chat'

const HOST = 100
const CHATS = [{ chat: 'c-1', pid: HOST, terminal: 't1', provider: 'claude' }]
const ENV = { HERDR_CHAT_HOST: '1', HC_TERMINAL_ID: 't1', HOME: '/nowhere' }

/** A process tree: pid → [parent pid, command]. */
const calls = (tree: Record<number, [number, string]>): ProcessCalls => ({
  parentOf: async pid => (tree[pid] ? { ppid: tree[pid][0], command: tree[pid][1] } : null),
  readChats: async () => CHATS,
})

test("the chat's own Claude, the MCP server's parent, finds the chat", async () => {
  const tree = { 200: [HOST, 'claude'] as [number, string] }
  assert.deepEqual(await chatOf(ENV, 200, calls(tree)), { chat: 'c-1', terminal: 't1' })
})

test('a hook that Claude ran in a shell finds the chat', async () => {
  const tree = { 300: [200, '/bin/sh'] as [number, string], 200: [HOST, 'claude'] as [number, string] }
  assert.deepEqual(await chatOf(ENV, 300, calls(tree)), { chat: 'c-1', terminal: 't1' })
})

test("a Claude the chat's agent started in its shell finds no chat", async () => {
  // host → claude (chat) → zsh → claude -p (nested) → hook shell
  const tree: Record<number, [number, string]> = {
    500: [400, 'sh'],
    400: [300, 'claude'],
    300: [200, '/bin/zsh'],
    200: [HOST, 'claude'],
  }
  assert.equal(await chatOf(ENV, 500, calls(tree)), null)
  assert.equal(await chatOf(ENV, 400, calls(tree)), null)
  // A shell that ran the nested Claude with exec leaves the chat's Claude as its parent.
  const exec: Record<number, [number, string]> = { 400: [200, 'claude'], 200: [HOST, 'claude'] }
  assert.equal(await chatOf(ENV, 400, calls(exec)), null)
})

test('a session outside herdr-chat finds no chat', async () => {
  const tree = { 200: [HOST, 'claude'] as [number, string] }
  assert.equal(await chatOf({ ...ENV, HERDR_CHAT_HOST: undefined }, 200, calls(tree)), null)
  assert.equal(await chatOf({ ...ENV, HC_TERMINAL_ID: undefined }, 200, calls(tree)), null)
  assert.equal(await chatOf({ ...ENV, HC_TERMINAL_ID: 't2' }, 200, calls(tree)), null)
})
