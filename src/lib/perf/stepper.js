import { testById } from './index.js'
import { testUrl } from './session.js'
import { AB_VARIANTS } from './plan.js'

/** The page URL for a plan step (a fresh page load: clean GPU). */
export function stepUrl(step, idx = 0) {
  const t = testById(step.testId)
  if (!t) return '/perf'
  const u = new URL(testUrl(t), window.location.origin)
  const v = AB_VARIANTS.find((x) => x.id === step.variant)
  if (v) for (const [k, val] of new URLSearchParams(v.params)) u.searchParams.set(k, val)
  u.searchParams.set('labstep', String(idx))
  return u.pathname + u.search
}

/** key under plan.results for a step */
export const stepKey = (st) => (st.kind === 'perf' ? st.testId : st.kind === 'ab' ? `${st.testId}:ab:${st.variant}` : `${st.testId}:${st.kind}`)

export const isStill = (t) => t.budget?.fps === 0 && !['home', 'now'].includes(t.group)
