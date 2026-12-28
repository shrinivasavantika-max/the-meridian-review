import './home.css'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import Home from './Home.jsx'

const root = createRoot(document.getElementById('root'))
flushSync(() => root.render(<Home />))
