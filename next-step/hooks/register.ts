import type { Register } from 'claude-code'

// The last line of a reply, when it is one `line to type` and nothing else.
const NEXT_STEP = /(?:^|\n)[ \t]*`([ \t]*[^`\s][^`\n]*)`\s*$/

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
    if (e.agentId === undefined && e.reason === 'answer' && !e.isAborted) nextStep = NEXT_STEP.exec(e.answer)?.[1]
    return next(e)
  })

  // With a written next step there is nothing to guess, so save the model request.
  on('ui.offer', { kind: 'suggestion' }, ($, e, next) => (nextStep === undefined ? next(e) : { isShown: false }))

  // A guess already under way: show the written next step in its place.
  on('prompt.suggest', { origin: { kind: 'suggestion' } }, ($, e, next) =>
    next(nextStep === undefined ? e : { ...e, text: nextStep }),
  )

  // The box takes a suggestion only once the turn is over.
  on('session.state', async ($, e, next) => {
    const result = await next(e)
    if (e.status === 'idle' && nextStep !== undefined) void $.prompt.suggest({ text: nextStep }).catch(() => undefined)
    return result
  })
}
