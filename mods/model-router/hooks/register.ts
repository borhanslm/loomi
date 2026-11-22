import type { Register } from 'claude-code'
import { bump, classify, isRetry, REVIEW_NOTE, type Tier } from './classify.ts'

// Descriptions of tasks whose subagent ended in an error, for escalation.
// Module memory: a reload starts it over, which only means no escalation.
const failed = new Set<string>()
const byAgent = new Map<string, string>()
const key = (d: string) => d.trim().toLowerCase()

export const register: Register = (on, options) => {
  const escalation = options.escalation !== false
  const sensitiveReview = options.sensitiveReview !== false
  const respectExplicit = options.respectExplicitModel !== false

  on('agent.spawn', async ($, e, next) => {
    const log = (msg: string) => $.ui.log(`model-router: ${msg}`, { to: 'debug' })

    if (e.subagentType === 'fork') return next(e) // forks always inherit
    if (e.model && respectExplicit) {
      log(`kept explicit model ${e.model} for "${e.description}"`)
      return next(e)
    }

    const c = classify(e.prompt, e.description)
    let tier: Tier = c.tier
    const why = [...c.reasons]

    if (sensitiveReview && c.sensitive && tier !== 'opus') {
      tier = 'opus'
      why.push('sensitive → opus')
    }
    if (escalation && (isRetry(e.prompt) || failed.has(key(e.description)))) {
      const up = bump(tier)
      if (up !== tier) why.push(`escalated ${tier} → ${up}`)
      tier = up
    }

    const prompt = sensitiveReview && c.sensitive ? e.prompt + REVIEW_NOTE : e.prompt
    log(`"${e.description}" → ${tier} (c=${c.complexity} r=${c.risk} s=${c.scope}; ${why.join('; ') || 'no signals'})`)
    $.ui.status(`subagent → ${tier}`)

    const res = await next({ ...e, model: tier, prompt })
    if (res.agentId) byAgent.set(res.agentId, key(e.description))
    return res
  }).catch(($, e, next) => {
    // Safe fallback: anything goes wrong → spawn exactly as the caller asked.
    $.ui.log('model-router: routing failed; spawning with the default model', { to: 'debug' })
    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    const d = e.agentId ? byAgent.get(e.agentId) : undefined
    if (d !== undefined) {
      if (e.reason === 'error' || e.reason === 'refusal') failed.add(d)
      else if (e.reason === 'answer') failed.delete(d)
    }
    return next(e)
  })
}
