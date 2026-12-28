import './app.css'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

// Drawn before the first paint, so moving here from the home page animates cleanly.
const root = createRoot(document.getElementById('root'))
flushSync(() => root.render(<App />))
