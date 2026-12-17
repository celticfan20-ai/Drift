import { useState } from 'react'
import { loadPlan } from '../../lib/perf/plan.js'
import { loadRun } from '../../lib/perf/session.js'
import LegacyRunner from './LegacyRunner.jsx'
import PlanRunner from './PlanRunner.jsx'

// Mounted once at the top of the app. Picks what (if anything) is running. With nothing running it
// renders nothing and holds no timers or listeners, so normal use pays nothing for the lab.
const planActive = () => {
  try {
    const plan = loadPlan()
    if (!plan || plan.status !== 'running') return false
    const step = plan.steps[plan.idx]
    return !!step && new URLSearchParams(window.location.search).get('perftest') === step.testId
  } catch { return false }
}

export default function Runner() {
  const [kind] = useState(() => { try { return planActive() ? 'plan' : loadRun()?.status === 'running' ? 'legacy' : null } catch { return null } })
  if (kind === 'plan') return <PlanRunner />
  if (kind === 'legacy') return <LegacyRunner />
  return null
}
