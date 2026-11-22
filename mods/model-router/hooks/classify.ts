// Pure classifier: no engine calls, so it is easy to test and cannot fail the spawn.
export type Tier = 'haiku' | 'sonnet' | 'opus'
export const TIERS: readonly Tier[] = ['haiku', 'sonnet', 'opus']

export type Classification = {
  tier: Tier
  complexity: number // 0..∞ points
  risk: number
  scope: number
  sensitive: boolean
  reasons: string[]
}

const COMPLEX = /\b(architect\w*|design|refactor\w*|migrat\w*|rewrite|redesign|concurren\w*|race condition|deadlock|performance|optimi[sz]\w*|algorithm|debug\w*|root cause|investigat\w*|implement\w*|integrat\w*|plan)\b/gi
const SIMPLE = /\b(find|search|list|locate|grep|look up|read|summari[sz]e|count|which file|where is|rename|typo|format)\b/gi
const SENSITIVE = /\b(auth\w*|passwords?|secrets?|credentials?|tokens?|api[ -]?keys?|oauth|jwt|crypto\w*|encrypt\w*|permissions?|rbac|payments?|billing|pii|gdpr|sql injection|xss|csrf|security|vulnerab\w*|\.env|private key)\b/gi
const RISKY = /\b(delete|drop|truncate|force[- ]push|rm -rf|production|prod|deploy\w*|database migration|schema|release|rollback|infra\w*|terraform|ci\/cd|pipeline)\b/gi
const BROAD = /\b(entire|whole|all|every|across|codebase|repo(sitory)?[- ]wide|monorepo|end[- ]to[- ]end|multiple (files|modules|packages|services))\b/gi
const PATH = /(?:^|\s)[\w.-]+(?:\/[\w.-]+)+\.\w+/g
const RETRY = /\b(retry|try again|previous attempt|still (fails|failing|broken)|didn'?t work|escalat\w*)\b/i

const hits = (re: RegExp, s: string) => [...new Set((s.match(re) ?? []).map(m => m.toLowerCase()))]

export function classify(prompt: string, description = ''): Classification {
  const text = `${description}\n${prompt}`
  const reasons: string[] = []

  const complexHits = hits(COMPLEX, text)
  const simpleHits = hits(SIMPLE, text)
  let complexity = complexHits.length * 2 - simpleHits.length
  if (text.length > 1500) complexity += 2
  else if (text.length > 500) complexity += 1
  if (complexHits.length) reasons.push(`complexity: ${complexHits.slice(0, 4).join(', ')}`)

  const sensitiveHits = hits(SENSITIVE, text)
  const riskyHits = hits(RISKY, text)
  const risk = sensitiveHits.length * 2 + riskyHits.length * 2
  if (sensitiveHits.length) reasons.push(`sensitive: ${sensitiveHits.slice(0, 4).join(', ')}`)
  if (riskyHits.length) reasons.push(`risk: ${riskyHits.slice(0, 4).join(', ')}`)

  const broadHits = hits(BROAD, text)
  const paths = new Set(text.match(PATH) ?? []).size
  const scope = broadHits.length * 2 + (paths >= 5 ? 2 : paths >= 2 ? 1 : 0)
  if (broadHits.length || paths) reasons.push(`scope: ${[...broadHits, paths ? `${paths} paths` : ''].filter(Boolean).join(', ')}`)

  const score = Math.max(0, complexity) + risk + scope
  const tier: Tier = score >= 6 ? 'opus' : score >= 2 ? 'sonnet' : 'haiku'
  return { tier, complexity, risk, scope, sensitive: sensitiveHits.length > 0, reasons }
}

export const isRetry = (prompt: string) => RETRY.test(prompt)
export const bump = (t: Tier): Tier => TIERS[Math.min(TIERS.indexOf(t) + 1, TIERS.length - 1)]

export const REVIEW_NOTE = `

---
[model-router] This task touches security-sensitive code. Before finishing:
- list every sensitive file or behaviour you changed and why;
- check for leaked secrets, weakened auth/permission checks, injection and unsafe defaults;
- do not print, log or commit credentials;
- end with a short "Sensitive change review" section stating residual risks.`
