import { Component } from 'react'
import { logError } from '../lib/errors.js'
import { navigate } from '../lib/router.js'

// Never a black screen: a calm message, one automatic retry after 400 ms (3 tries 150 ms apart for a
// WebGL context failure), then Home. `resetKey` (the route) clears a stuck error on navigation.
export default class ErrorBoundary extends Component {
  state = { err: null, tries: 0, auto: false }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) {
    logError(this.props.name || 'ui', err)
    const gl = err?.name === 'GLContextError'
    const tries = this.state.tries + 1
    const max = gl ? 3 : 1
    if (tries <= max) {
      this.setState({ tries, auto: true })
      this.timer = setTimeout(() => this.setState({ err: null, auto: false }), gl ? 150 : 400)
    } else {
      this.setState({ tries, auto: false })
      if (this.props.homeOnFail && !gl && window.location.pathname !== '/') { this.timer2 = setTimeout(() => navigate('/'), 900) }
    }
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.err) this.reset()
  }
  componentWillUnmount() { clearTimeout(this.timer); clearTimeout(this.timer2) }
  reset = () => { clearTimeout(this.timer2); this.setState({ err: null, tries: 0, auto: false }) }
  render() {
    const { err, auto } = this.state
    if (!err) return this.props.children
    if (this.props.quiet) return null
    return (
      <div className="err-screen" role="alert" data-error-screen={err.name === 'GLContextError' ? 'gl' : 'ui'}>
        <p className="err-title">{err.name === 'GLContextError' ? 'The 3D view could not start.' : 'Something went wrong.'}</p>
        <p className="err-sub">{auto ? 'Trying again…' : 'Tap to retry.'}</p>
        <div className="err-btns">
          <button onClick={this.reset}>Retry</button>
          <button onClick={() => { this.reset(); navigate('/') }}>Home</button>
        </div>
      </div>
    )
  }
}
