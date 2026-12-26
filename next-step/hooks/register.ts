import type { Register } from 'claude-code'

// The last line of a reply, when it is one `line to type` and nothing else.
const NEXT_STEP = /(?:^|\n)[ \t]*`([ \t]*[^`\s][^`\n]*)`\s*$/

// The box takes a suggestion only once the turn is over, a moment after `turn.complete`.
const RETRY_MS = 200
const MAX_TRIES = 25

export const register: Register = on => {
  let nextStep: string | undefined

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) nextStep = undefined
    return next(e)
  })

  // /clear, /resume and /fork open another chat in the same process.
  on('classic.SessionStart', { source: ['clear', 'resume', 'fork'] }, ($, e, next) => {
    nextStep = undefined
    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    if (e.agentId !== undefined || e.reason !== 'answer' || e.isAborted) return next(e)
    const step = NEXT_STEP.exec(e.answer)?.[1]
    nextStep = step
    const propose = async (triesLeft: number): Promise<void> => {
      if (step === undefined || step !== nextStep) return
      const { isShown } = await $.prompt.suggest({ text: step }).catch(() => ({ isShown: false }))
      if (!isShown && triesLeft > 1) $.clock.after(RETRY_MS, () => void propose(triesLeft - 1))
    }
    void propose(MAX_TRIES)
    return next(e)
  })

  // With a written next step there is nothing to guess, so save the model request.
  on('ui.offer', { kind: 'suggestion' }, ($, e, next) => (nextStep === undefined ? next(e) : { isShown: false }))

  // A guess already under way: show the written next step in its place.
  on('prompt.suggest', { origin: { kind: 'suggestion' } }, ($, e, next) =>
    next(nextStep === undefined ? e : { ...e, text: nextStep }),
  )
}
