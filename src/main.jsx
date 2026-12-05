import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './ui/ui.css'
import { initTheme } from './ui/theme.jsx'
import App from './App.jsx'

initTheme()
createRoot(document.getElementById('root')).render(<App />)
