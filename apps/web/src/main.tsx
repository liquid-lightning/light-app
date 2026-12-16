import '@/theme/global.css'
import '@/localization'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/App'
import { installGlobalErrorListeners } from '@/core/errors/global-listeners'

installGlobalErrorListeners()

const root = createRoot(document.getElementById('root') as Element)

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
)
