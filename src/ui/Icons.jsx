// One consistent icon set: 24px grid, 1.5 stroke, round caps. Colour = currentColor.
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
export const IconBack = (p) => <svg {...base} {...p}><path d="M14.5 5.5 8 12l6.5 6.5" /></svg>
export const IconInfo = (p) => <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.2" /><circle cx="12" cy="7.9" r="0.6" fill="currentColor" /></svg>
export const IconSound = ({ off, ...p }) => (
  <svg {...base} {...p}><path d="M4.5 9.5v5h3.2L12 18V6L7.7 9.5Z" />{off ? <path d="m16 9.5 4 5m0-5-4 5" /> : <><path d="M15.3 9.3a4 4 0 0 1 0 5.4" /><path d="M17.8 7a7.2 7.2 0 0 1 0 10" /></>}</svg>
)
export const IconList = (p) => <svg {...base} {...p}><path d="M8 7h10M8 12h10M8 17h10" /><circle cx="4.8" cy="7" r="0.6" fill="currentColor" /><circle cx="4.8" cy="12" r="0.6" fill="currentColor" /><circle cx="4.8" cy="17" r="0.6" fill="currentColor" /></svg>
export const IconRecenter = (p) => <svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" /></svg>
export const IconTilt = (p) => <svg {...base} {...p}><rect x="8" y="5" width="8" height="14" rx="2" /><path d="M4.6 8.5a8.4 8.4 0 0 0 0 7M19.4 8.5a8.4 8.4 0 0 1 0 7" /></svg>
export const IconNight = ({ on, ...p }) => (
  <svg {...base} {...p}><path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z" fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.25 : 0} /></svg>
)
export const IconChevron = (p) => <svg {...base} {...p}><path d="M9.5 6l6 6-6 6" /></svg>
export const IconArrow = (p) => <svg {...base} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
// Sleep timer: a crescent with a small "z" (the night-mode button is a plain crescent)
export const IconMoon = (p) => (
  <svg {...base} {...p}><path d="M14.6 15.6A6.4 6.4 0 0 1 8.4 7.4a6.4 6.4 0 1 0 6.2 8.2Z" /><path d="M14.5 4.6h4l-4 4.6h4" /></svg>
)
// Music: a beamed note pair. `off` adds the same slash the sound icon uses for its muted state.
export const IconMusic = ({ off, ...p }) => (
  <svg {...base} {...p}><path d="M9 17.5V6.8l9-1.9v10.6" /><circle cx="6.8" cy="17.6" r="2.2" /><circle cx="15.8" cy="15.6" r="2.2" />{off && <path d="M4 4l16 16" />}</svg>
)

export function IconMore(props) {
  return (<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" {...props}><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>)
}
