import { expect, test } from 'claude-code/testing'

const END = { turnId: 't', durationMs: 1, isAborted: false, reason: 'answer' } as const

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
  test(`idle after ${JSON.stringify(answer)}`, async ($, on) => {
    const shown: string[] = []
    on('prompt.suggest', (_, e) => {
      shown.push(e.text)
      return { isShown: true }
    })
    on('turn.complete', (_, e) => ({ text: e.answer }))
    on('session.state', (_, e) => ({ status: e.status }))
    on('ui.offer', () => ({ isShown: true }))
    await $.turn.complete({ ...END, answer })
    await $.session.state({ status: 'idle' })
    expect(shown).toEqual([...wanted])

    const offer = await $.ui.offer({ kind: 'suggestion', place: 'prompt', id: 'prompt-suggestion' })
    expect(offer.isShown).toBe(wanted.length === 0)
  })
}

test('a cleared chat drops the old next step', async ($, on) => {
  const shown: string[] = []
  on('prompt.suggest', (_, e) => {
    shown.push(e.text)
    return { isShown: true }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.state', (_, e) => ({ status: e.status }))
  on('classic.SessionStart', () => ({}))
  await $.turn.complete({ ...END, answer: 'Done.\n\n`run the tests`' })
  await $.classic.SessionStart({ source: 'clear' } as never)
  await $.session.state({ status: 'idle' })
  expect(shown).toEqual([])
})

test('an interrupted reply gives no next step', async ($, on) => {
  const shown: string[] = []
  on('prompt.suggest', (_, e) => {
    shown.push(e.text)
    return { isShown: true }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.state', (_, e) => ({ status: e.status }))
  await $.turn.complete({ ...END, isAborted: true, answer: 'Done.\n\n`run the tests`' })
  await $.session.state({ status: 'idle' })
  expect(shown).toEqual([])
})
