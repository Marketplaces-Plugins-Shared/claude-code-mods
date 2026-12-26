import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const END = { turnId: 't', durationMs: 1, isAborted: false, reason: 'answer' } as const
const STEP = 'Done.\n\n`run the tests`'

// The engine beneath the mod: a box that refuses the first `refusals` suggestions.
const engine = (on: On, refusals = 0) => {
  const clock = mock.clock(on)
  const shown: string[] = []
  on('prompt.suggest', (_, e) => {
    if (refusals-- > 0) return { isShown: false }
    shown.push(e.text)
    return { isShown: true }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.offer', () => ({ isShown: true }))
  on('classic.SessionStart', () => ({}))
  return { clock, shown }
}

for (const [answer, wanted] of [
  ['Done. To start it, type:\n\n`fix the agent settings`\n', ['fix the agent settings']],
  ['Done. I changed `a.py`.', []],
  ['Pick `a`\nor `b`', []],
  ['Done.\n\n`  `', []],
  ['Run this:\n\n```\nnpm test\n```', []],
  ['Run this:\n\n```\nnpm test\n```\n', []],
  ['Done.\n\n`a`b`', []],
  ['Done.\n\n``a``', []],
  [`Done.\n\n\`${'x'.repeat(300)}\``, ['x'.repeat(300)]],
] as const) {
  test(`a reply ending ${JSON.stringify(answer.slice(0, 60))}`, async ($, on) => {
    const { clock, shown } = engine(on)
    await $.turn.complete({ ...END, answer })
    await clock.advance(10_000)
    expect(shown).toEqual([...wanted])
    const offer = await $.ui.offer({ kind: 'suggestion', place: 'prompt', id: 'prompt-suggestion' })
    expect(offer.isShown).toBe(wanted.length === 0)
  })
}

test('it tries again until the box accepts, with no idle event', async ($, on) => {
  const { clock, shown } = engine(on, 3)
  await $.turn.complete({ ...END, answer: STEP })
  expect(shown).toEqual([])
  await clock.advance(10_000)
  expect(shown).toEqual(['run the tests'])
})

test('it stops trying in a box that never accepts', async ($, on) => {
  const { clock, shown } = engine(on, 25)
  await $.turn.complete({ ...END, answer: STEP })
  await clock.advance(60_000)
  expect(shown).toEqual([])
})

test('a cleared chat drops the old next step', async ($, on) => {
  const { clock, shown } = engine(on, 1)
  await $.turn.complete({ ...END, answer: STEP })
  await $.classic.SessionStart({ source: 'clear' })
  await clock.advance(10_000)
  expect(shown).toEqual([])
})

for (const [name, end] of [
  ['an interrupted reply', { isAborted: true }],
  ["a subagent's reply", { agentId: 'a1' }],
] as const) {
  test(`${name} gives no next step`, async ($, on) => {
    const { clock, shown } = engine(on)
    await $.turn.complete({ ...END, ...end, answer: STEP })
    await clock.advance(10_000)
    expect(shown).toEqual([])
  })
}
