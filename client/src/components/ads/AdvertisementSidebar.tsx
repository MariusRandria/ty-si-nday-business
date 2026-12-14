import { useI18n } from '../../i18n'
import orangePromo from '../../assets/orange.jpg'
import './advertisement-sidebar.css'

export function AdvertisementSidebar() {
  const { t } = useI18n()

  return (
    <section className="advertisement-sidebar" aria-label={t('Espace publicitaire')}>
      <header className="advertisement-sidebar-heading">
        <div>
          <span>{t('Publicité')}</span>
          <h2>{t('Offre Orange')}</h2>
        </div>
      </header>
      <img src={orangePromo} alt={t('Promotion Orange')} loading="lazy" decoding="async" />
    </section>
  )
}
