import { ArrowRight } from 'lucide-react'
import { Button } from '../ui/Button'
import './brand.css'
import tySyNdayLogo from '../../assets/LOGO.png'

export function Hero() {
  return (
    <section className="brand-hero" id="accueil">
      <div className="brand-hero-inner">
        <div>
          <p>TY SY NDAY BUSINESS</p>
          <h1>Faites avancer votre activité <span className="brand-hero-script">avec Ty Sy Nday</span></h1>
          <p>Conseil, formation et solutions numériques pour les entreprises et les porteurs de projet.</p>
          <div className="brand-hero-actions">
            <Button variant="secondary" onClick={() => document.querySelector('#services')?.scrollIntoView({ behavior: 'smooth' })}>Voir nos services</Button>
            <Button variant="primary" onClick={() => document.querySelector('#contact')?.scrollIntoView({ behavior: 'smooth' })}>Parlons de votre projet <ArrowRight size={18} /></Button>
          </div>
        </div>
        <img className="brand-hero-visual" src={tySyNdayLogo} alt="Logo Ty sy Nday Business" />
      </div>
      <svg className="brand-hero-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M0 75 C280 5 480 120 760 55 C1040-10 1230 65 1440 28 L1440 120 L0 120Z" /></svg>
    </section>
  )
}
