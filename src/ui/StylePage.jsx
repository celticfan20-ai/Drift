import { navigate } from '../lib/router.js'
import { IconBack, IconInfo, IconSound, IconRecenter, IconChevron, IconArrow } from './Icons.jsx'
import { IconButton, NightButton, Section, Readout } from './Chrome.jsx'
import './style.css'

// Hidden /style page: every token in one place.
const colors = [
  ['--ink', 'Ink'], ['--ink-raised', 'Ink raised'], ['--text-1', 'Text 1'], ['--text-2', 'Text 2'], ['--text-3', 'Text 3'],
  ['--accent-jupiter', 'Jupiter'], ['--accent-mars', 'Mars'], ['--accent-moon', 'Moon'], ['--accent-venus', 'Venus'], ['--accent-titan', 'Titan'], ['--accent-saturn', 'Saturn'],
  ['--live', 'Live'], ['--typical', 'Typical'], ['--estimated', 'Estimated'],
]
const sizes = [['56', 'Wordmark'], ['40', 'Screen title'], ['28', 'Card title'], ['20', 'Section title'], ['16', 'Body'], ['14', 'Secondary'], ['12', 'Caption']]

export default function StylePage() {
  return (
    <div className="sty">
      <div className="sty-col">
        <div className="sty-bar"><IconButton label="Home" onClick={() => navigate('/')}><IconBack /></IconButton><NightButton /></div>
        <h1 className="t-display" style={{ fontSize: 'var(--fs-56)', margin: '24px 0 4px', lineHeight: 1 }}>Style</h1>
        <p style={{ color: 'var(--text-2)', margin: 0 }}>Drift design tokens: an observatory at night.</p>

        <h2 className="t-display">Fonts</h2>
        <p className="t-display" style={{ fontSize: 'var(--fs-40)', margin: 0, lineHeight: 1.05 }}>Instrument Serif <i>italic</i></p>
        <p style={{ fontSize: 'var(--fs-20)', margin: '8px 0' }}>Geist 400 / <b style={{ fontWeight: 500 }}>500</b> for interface and body</p>
        <p className="t-mono" style={{ fontSize: 'var(--fs-20)', margin: 0 }}>Geist Mono 0123456789 <span className="unit">km</span></p>

        <h2 className="t-display">Type scale</h2>
        {sizes.map(([n, role]) => (
          <div key={n} className="sty-row">
            <span className="t-mono unit">{n}px</span>
            <span className={n >= 20 ? 't-display' : ''} style={{ fontSize: `var(--fs-${n})`, lineHeight: 1.15 }}>{role}</span>
          </div>
        ))}
        <div className="sty-row"><span className="t-mono unit">eyebrow</span><span className="t-eyebrow" style={{ '--accent': 'var(--accent-jupiter)' }}>Best view right now</span></div>

        <h2 className="t-display">Colour</h2>
        <div className="sty-swatches">
          {colors.map(([v, n]) => (
            <div key={v}><span style={{ background: `var(${v})` }} /><b>{n}</b><small className="t-mono">{v}</small></div>
          ))}
        </div>

        <h2 className="t-display">Space, radius, motion</h2>
        <div className="sty-scale">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <span key={n} style={{ width: `var(--sp-${n})`, height: `var(--sp-${n})` }} title={`--sp-${n}`} />)}</div>
        <div className="sty-scale">{[1, 2, 3].map((n) => <span key={n} style={{ width: 56, height: 56, borderRadius: `var(--r-${n})`, border: '1px solid var(--hairline-strong)', background: 'none' }} />)}</div>
        <p className="t-mono unit" style={{ fontSize: 'var(--fs-12)' }}>--dur-1 200ms · --dur-2 400ms · --dur-3 800ms · --ease cubic-bezier(.22,.7,.2,1)</p>

        <h2 className="t-display">Icons and buttons</h2>
        <div className="sty-icons">
          <IconButton label="Back"><IconBack /></IconButton>
          <IconButton label="Info" on><IconInfo /></IconButton>
          <IconButton label="Sound"><IconSound /></IconButton>
          <IconButton label="Sound off"><IconSound off /></IconButton>
          <IconButton label="Recenter"><IconRecenter /></IconButton>
          <NightButton />
          <IconButton label="Next"><IconChevron /></IconButton>
          <IconButton label="Go"><IconArrow /></IconButton>
        </div>

        <h2 className="t-display">Card</h2>
        <div className="pc" style={{ '--accent': 'var(--accent-mars)', height: 180 }}>
          <div className="pc-shade" style={{ background: 'linear-gradient(135deg,#3a2016,#0b0707)' }} />
          <div className="pc-text"><div className="t-eyebrow">Mars</div><div className="pc-name t-display">Jezero Crater</div><div className="pc-line t-mono">8:37 PM · Sun 12° below</div></div>
          <div className="pc-state glass t-mono"><span className="dot" />Night</div>
        </div>

        <h2 className="t-display">Sheet</h2>
        <div className="glass" style={{ borderRadius: 'var(--r-3)', padding: 'var(--sp-4) var(--sp-5)' }}>
          <div className="v-grab-bar" style={{ margin: '0 auto 8px' }} />
          <div style={{ '--accent': 'var(--accent-mars)' }}>
            <Section title="Here">
              <Readout label="Local time" tag="LIVE" sub="Mean solar time, sol 1,800."><span className="big t-mono">8:37 PM</span></Readout>
              <Readout label="Gravity" tag="TYPICAL"><span className="t-mono">0.38<span className="unit">× Earth</span></span></Readout>
            </Section>
          </div>
        </div>
      </div>
    </div>
  )
}
