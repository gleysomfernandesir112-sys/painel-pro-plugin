import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { purgeLegacySecrets } from './utils/purgeLegacySecrets'
import { installDropdownAutoFlip } from './utils/dropdownAutoFlip'

purgeLegacySecrets()
installDropdownAutoFlip()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
