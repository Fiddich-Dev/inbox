import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

import { handleHook } from '../src/hook'
import { chatServer } from '../src/server'
import { readClaim, readState } from '../src/state'
import { CHAT } from '../src/texts'

// No `hc` on PATH and a scratch HOME, so the label reports start nothing and touch no real terminal.
let root = ''
let env: NodeJS.ProcessEnv = {}
const savedPath = process.env.PATH
before(() => {
  root = mkdtempSync(join(tmpdir(), 'inbox-chat-hooks-'))
  env = { HOME: root, HERDR_APP_HOME: join(root, 'app'), HC_TERMINAL_ID: 't1', HERDR_CHAT_HOST: '1' }
  process.env.PATH = '/usr/bin:/bin'
})
after(() => {
  process.env.PATH = savedPath
  rmSync(root, { recursive: true, force: true })
})

const CHAT_OF = { chat: 'c-1', terminal: 't1' }
const dir = () => join(root, 'state')
const published = (id: string) => join(root, 'app', 'inbox', 'sessions', `${id}.json`)
const hook = (input: Parameters<typeof handleHook>[0]) => handleHook(input, env, CHAT_OF, dir())

test('a chat session claims its terminal, records, publishes and lets go', async () => {
  const start = await hook({ hook_event_name: 'SessionStart', session_id: 's1', cwd: '/work', source: 'startup' })
  const guidance = start?.hookSpecificOutput.additionalContext ?? ''
  assert.match(guidance, new RegExp(CHAT.recordTool))
  assert.deepEqual({ ...(await readClaim(dir(), 't1')), at: 0 }, { sessionId: 's1', chat: 'c-1', cwd: '/work', at: 0 })

  await hook({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'Pick a color' })
  assert.equal((await readState(dir(), 's1')).presence.isTurnRunning, true)

  const delivered: string[] = []
  const server = chatServer(
    dir(),
    { kind: 'terminal', terminal: 't1', appHome: join(root, 'app'), hc: ['hc'], herdrApp: [] },
    async (_chat, text) => {
      delivered.push(text)
      return null
    },
  )
  const answer = await server.callTool('record', { kind: 'question', ask: 'Red or blue?', options: ['Red', 'Blue'] })
  assert.equal(answer.isError, undefined)
  const s = await readState(dir(), 's1')
  assert.deepEqual(
    s.ledger.items.map(i => [i.kind, i.ask]),
    [['question', 'Red or blue?']],
  )
  assert.ok(existsSync(published('s1')))
  assert.match(readFileSync(published('s1'), 'utf8'), /Red or blue\?/)

  await hook({ hook_event_name: 'Stop', session_id: 's1' })
  const ended = await readState(dir(), 's1')
  assert.equal(ended.presence.isTurnRunning, false)
  assert.equal(ended.presence.turnsApplied, ended.presence.turnsStarted)
  assert.deepEqual(ended.lastAnswers, { ledger: null, status: null })

  await hook({ hook_event_name: 'SessionEnd', session_id: 's1' })
  assert.equal(await readClaim(dir(), 't1'), null)
  assert.equal(existsSync(published('s1')), false)
  server.stop()
})

test('a tool call with no claimed session says the inbox is not shown', async () => {
  const server = chatServer(join(root, 'empty'), {
    kind: 'terminal',
    terminal: 't9',
    appHome: join(root, 'app'),
    hc: ['hc'],
    herdrApp: [],
  })
  const answer = await server.callTool('record', { kind: 'task', ask: 'x' })
  assert.equal(answer.isError, true)
})

test('a chat that got the plugin after its start claims its terminal at its first prompt', async () => {
  const first = await hook({ hook_event_name: 'UserPromptSubmit', session_id: 's2', cwd: '/late', prompt: 'Hello' })
  assert.match(first?.hookSpecificOutput.additionalContext ?? '', new RegExp(CHAT.recordTool))
  assert.equal((await readClaim(dir(), 't1'))?.sessionId, 's2')

  const second = await hook({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt: 'Again' })
  assert.doesNotMatch(second?.hookSpecificOutput.additionalContext ?? '', new RegExp(CHAT.recordTool))
  await hook({ hook_event_name: 'SessionEnd', session_id: 's2' })
})
