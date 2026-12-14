import { Compass, GraduationCap, Lightbulb, Code2 } from 'lucide-react'
import './brand.css'

const services = [
  { title: 'Conseil & accompagnement', icon: Compass, text: 'Définissez vos priorités et les prochaines étapes de votre projet.' },
  { title: 'Formation', icon: GraduationCap, text: 'Des formations pratiques adaptées à votre activité.' },
  { title: 'Innovation', icon: Lightbulb, text: 'Testez vos idées et donnez-leur une forme concrète.' },
  { title: 'Développement numérique', icon: Code2, text: 'Des outils numériques conçus selon vos besoins.' },
]

export function Services() {
  return (
    <section className="brand-services" id="services" aria-labelledby="services-title">
      <p>Nos services</p>
      <h2 id="services-title">Comment nous pouvons vous aider</h2>
      <div className="brand-services-grid">
        {services.map(({ title, icon: Icon, text }) => <article className="brand-service-card" key={title}><span className="brand-service-card-icon"><Icon size={26} strokeWidth={1.7} /></span><h3>{title}</h3><p>{text}</p></article>)}
      </div>
    </section>
  )
}
