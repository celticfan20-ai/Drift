import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './ui/ui.css'
import { initTheme } from './ui/theme.jsx'
import App from './App.jsx'
import { startOffline } from './lib/offline.js'
import { installViewport } from './lib/viewport.js'

initTheme()
startOffline()
installViewport() // sizes the app to the physical screen in the installed iPhone app (see src/lib/viewport.js)
createRoot(document.getElementById('root')).render(<App />)
