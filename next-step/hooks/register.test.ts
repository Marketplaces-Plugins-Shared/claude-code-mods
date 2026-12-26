import { expect, test } from 'claude-code/testing'

const END = { turnId: 't', durationMs: 1, isAborted: false, reason: 'answer' } as const

for (const [answer, wanted] of [
  ['Done. To start it, type:\n\n`fix the agent settings`\n', ['fix the agent settings']],
  ['Done. I changed `a.py`.', []],
  ['Pick `a`\nor `b`', []],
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
