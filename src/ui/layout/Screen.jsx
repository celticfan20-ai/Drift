// A scrolling dock screen: clears the top safe area and the dock, never scrolls sideways.
export default function Screen({ title, lede, right, children, className = '' }) {
  return (
    <main className={`screen ${className}`}>
      <div className="screen-stars" aria-hidden="true" />
      <div className="screen-col">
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
