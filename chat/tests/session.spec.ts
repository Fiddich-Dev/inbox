import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { fakeHostWith, runSessionScript } from '../../tests/session-script'
import { exclusiveRun, readState, updateState } from '../src/state'
import type { ChatState } from '../src/state'

const SESSION_ID = 'script'

test("one scripted session runs through the chat's storage", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inbox-chat-script-'))
  try {
    const host = fakeHostWith<ChatState>({
      read: () => readState(dir, SESSION_ID),
      update: change => updateState(dir, SESSION_ID, change),
      exclusive: fn => exclusiveRun(dir, SESSION_ID, fn),
    })
    await runSessionScript(host, (actual, expected, label) => assert.deepEqual(actual, expected, label))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
