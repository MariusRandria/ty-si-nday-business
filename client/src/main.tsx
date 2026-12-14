import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './dashboard-brand.css'
import App from './App.tsx'
import { StartupLoadingScreen } from './components/ui/StartupLoadingScreen'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<StartupLoadingScreen />}>
      <App />
    </Suspense>
  </StrictMode>,
)
