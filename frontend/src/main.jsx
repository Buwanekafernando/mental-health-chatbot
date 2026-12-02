import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { APP_NAME, APP_DESCRIPTION } from './config/appConfig.js'

document.title = APP_NAME;
document.querySelector('meta[name="description"]')?.setAttribute('content', APP_DESCRIPTION);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
