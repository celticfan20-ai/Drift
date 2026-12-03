import * as Astronomy from 'astronomy-engine'
import { MS_PER_DAY } from './constants.js'

const NAMES = [
  'New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
  'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent',
]

/**
 * Phase of the Moon. `angle` is the Moon's elongation east of the Sun along the ecliptic:
 * 0 = new, 90 = first quarter, 180 = full, 270 = last quarter.
 * Names switch at the principal phases ±~3.4° (about 6 hours) so "Full Moon" is a moment, not a day.
 */
export function moonPhase(date = new Date()) {
  const angle = Astronomy.MoonPhase(date)
  const illum = Astronomy.Illumination(Astronomy.Body.Moon, date)
  const percent = illum.phase_fraction * 100
  // Quarter/full/new are narrow; between them use crescent/gibbous.
  const near = (t) => Math.min(Math.abs(angle - t), 360 - Math.abs(angle - t)) < 6
  let name
  if (near(0)) name = NAMES[0]
  else if (near(90)) name = NAMES[2]
  else if (near(180)) name = NAMES[4]
  else if (near(270)) name = NAMES[6]
  else if (angle < 90) name = NAMES[1]
  else if (angle < 180) name = NAMES[3]
  else if (angle < 270) name = NAMES[5]
  else name = NAMES[7]
  const nextFull = Astronomy.SearchMoonPhase(180, date, 40)
  const nextNew = Astronomy.SearchMoonPhase(0, date, 40)
  const daysToFull = (nextFull.date - date) / MS_PER_DAY
  return {
    angle,
    percentIlluminated: percent,
    name,
    waxing: angle < 180,
    nextFullMoon: nextFull.date,
    nextNewMoon: nextNew.date,
    daysToFullMoon: daysToFull,
  }
}
