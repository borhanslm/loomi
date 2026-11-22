import { expect, test } from 'claude-code/testing'
import { classify } from './classify.ts'

const base = { tool_use_id: 't1', description: '', subagentType: 'general-purpose', parentModel: 'claude-opus-5-5' }

test('classifier tiers', () => {
  expect(classify('Find where the config file is loaded').tier).toBe('haiku')
  expect(classify('Implement a debounce helper and add unit tests for it').tier).toBe('sonnet')
  expect(classify('Refactor the architecture across the entire codebase and migrate every service to the new database schema').tier).toBe('opus')
  expect(classify('Rotate the API key used by auth').sensitive).toBe(true)
})

async function spawnModel($: any, on: any, input: object) {
  let seen: any
  on('agent.spawn', (_: any, e: any) => { seen = e; return { model: e.model ?? 'inherit', agentId: 'a1' } })
  await $.agent.spawn({ ...base, ...input })
  return seen
}

test('simple task goes to haiku', async ($, on) => {
  const e = await spawnModel($, on, { prompt: 'List the files in src', description: 'list files' })
  expect(e.model).toBe('haiku')
})

test('sensitive task goes to opus with a review note', async ($, on) => {
  const e = await spawnModel($, on, { prompt: 'Fix the password reset flow', description: 'fix reset' })
  expect(e.model).toBe('opus')
  expect(e.prompt).toContain('Sensitive change review')
})

test('retry escalates one tier', async ($, on) => {
  const e = await spawnModel($, on, { prompt: 'List the files in src again, previous attempt failed', description: 'list' })
  expect(e.model).toBe('sonnet')
})

test('explicit model is kept', async ($, on) => {
  const e = await spawnModel($, on, { prompt: 'List files', description: 'x', model: 'opus' })
  expect(e.model).toBe('opus')
})

test('options can turn sensitive review off', { options: { sensitiveReview: false } }, async ($, on) => {
  const e = await spawnModel($, on, { prompt: 'Read the password docs', description: 'read' })
  expect(e.prompt).not.toContain('Sensitive change review')
})
