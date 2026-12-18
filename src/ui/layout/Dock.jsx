import { navigate, usePath } from '../../lib/router.js'
import { DOCK_TABS, activeTab } from './routes.js'

const I = {
  home: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  worlds: <><circle cx="12" cy="12" r="7.5" /><ellipse cx="12" cy="12" rx="11" ry="3.2" transform="rotate(-18 12 12)" /></>,
  now: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  weather: <path d="M7 17.5h9.5a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 7.3 9.4 4 4 0 0 0 7 17.5z" />,
  more: <><circle cx="6" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18" cy="12" r="1.3" /></>,
}
const Icon = ({ id }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[id]}</svg>

/** Persistent bottom navigation on the non-immersive screens. */
export default function Dock({ moreOpen, onMore }) {
  const path = usePath()
  const active = moreOpen ? 'more' : activeTab(path)
  const tabs = [...DOCK_TABS, { id: 'more', label: 'More' }]
  return (
    <nav className="dock" aria-label="Main">
      {tabs.map((t) => (
        <button
          key={t.id}
          className={`dock-tab ${active === t.id ? 'on' : ''}`}
          aria-current={active === t.id ? 'page' : undefined}
          onClick={() => (t.id === 'more' ? onMore() : navigate(t.path))}
        >
          <Icon id={t.id} />
          <span className="dock-label">{t.label}</span>
          <i className="dock-dot" aria-hidden="true" />
        </button>
      ))}
    </nav>
  )
}
