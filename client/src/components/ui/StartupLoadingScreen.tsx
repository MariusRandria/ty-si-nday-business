import brandLogo from '../../assets/LOGO-NAV.png'
import './startup-loading-screen.css'

type Props = { theme?: 'light' | 'dark' }

function getPreferredTheme(): 'light' | 'dark' {
  const savedTheme = window.localStorage.getItem('innovcom-theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function StartupLoadingScreen({ theme = getPreferredTheme() }: Props) {
  return (
    <main className={`startup-loading startup-loading-${theme}`} role="status" aria-live="polite" aria-busy="true">
      <div className="startup-loading-content">
        <img className="startup-loading-logo" src={brandLogo} alt="Ty sy Nday Business" />
        <div
          className="startup-loading-progress"
          role="progressbar"
          aria-label="Chargement de Ty sy Nday Business"
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span className="startup-loading-progress-indicator" aria-hidden="true" />
        </div>
      </div>
    </main>
  )
}
