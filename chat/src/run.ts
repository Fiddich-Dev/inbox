// The shared `Run`: runs one command and gives its exit code and output.
import { spawn } from 'node:child_process'

import { TIMED_OUT_CODE, UNSTARTABLE_CODE } from '../../core/domain/gh'
import type { Run } from '../../core/domain/gh'

export const run: Run = (args, { cwd, timeoutMs }) =>
  new Promise(resolve => {
    const [file = '', ...rest] = args
    let stdout = ''
    let stderr = ''
    let isTimedOut = false
    const child = spawn(file, rest, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    const timer = setTimeout(() => {
      isTimedOut = true
      child.kill('SIGTERM')
    }, timeoutMs)
    child.stdout.on('data', d => (stdout += d))
    child.stderr.on('data', d => (stderr += d))
    child.on('error', err => {
      clearTimeout(timer)
      resolve({ code: UNSTARTABLE_CODE, stdout, stderr: err.message })
    })
    child.on('close', code => {
      clearTimeout(timer)
      resolve({ code: isTimedOut ? TIMED_OUT_CODE : (code ?? 1), stdout, stderr })
    })
  })
