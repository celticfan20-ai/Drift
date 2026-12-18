import { IconBack } from '../Icons.jsx'

// A scrolling dock screen: clears the top safe area and the dock, never scrolls sideways.
// `back` ({ label, onClick }) adds a back button above the title.
export default function Screen({ title, lede, right, back, children, className = '' }) {
  return (
    <main className={`screen ${className}`}>
      <div className="screen-stars" aria-hidden="true" />
      <div className="screen-col">
        {back && <button className="screen-back" onClick={back.onClick}><IconBack /> {back.label}</button>}
        {(title || right) && (
          <header className="screen-head">
            <div>
              {title && <h1 className="screen-title t-display">{title}</h1>}
              {lede && <p className="screen-lede">{lede}</p>}
            </div>
            {right && <div className="screen-right">{right}</div>}
          </header>
        )}
        {children}
      </div>
    </main>
  )
}
