import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CommunityPostMedia } from '../api/client'
import { useI18n } from '../i18n'
import './community-post-gallery.css'

function isVideo(url: string) {
  return /\.(mp4|webm)(?:$|[?#])/i.test(url)
}

export function CommunityPostGallery({ media, imageUrl, title }: {
  media?: CommunityPostMedia[]
  imageUrl?: string | null
  title: string
}) {
  const { language } = useI18n()
  const [activeIndex, setActiveIndex] = useState(0)
  const imageUrls = media?.length ? media.map((item) => item.fileUrl) : imageUrl ? [imageUrl] : []
  if (!imageUrls.length) return null

  const index = Math.min(activeIndex, imageUrls.length - 1)
  const activeUrl = imageUrls[index]
  const labels = language === 'en'
    ? { previous: 'Previous slide', next: 'Next slide', slide: 'Slide', of: 'of', choose: 'Show slide' }
    : language === 'de'
      ? { previous: 'Vorherige Folie', next: 'Nächste Folie', slide: 'Folie', of: 'von', choose: 'Folie anzeigen' }
      : { previous: 'Diapositive précédente', next: 'Diapositive suivante', slide: 'Diapositive', of: 'sur', choose: 'Afficher la diapositive' }

  return <figure className={`community-post-gallery${imageUrls.length > 1 ? ' has-slides' : ''}`}>
    <div className="community-post-gallery-stage">
      {isVideo(activeUrl)
        ? <video className="community-post-image community-post-video" src={activeUrl} controls preload="metadata" playsInline aria-label={`${title} · ${labels.slide} ${index + 1}`} />
        : <img className="community-post-image" src={activeUrl} alt={`${title} · ${labels.slide} ${index + 1}`} loading="lazy" />}
      {imageUrls.length > 1 && <>
        <button
          type="button"
          className="community-post-gallery-arrow previous"
          aria-label={labels.previous}
          onClick={() => setActiveIndex((current) => (Math.min(current, imageUrls.length - 1) - 1 + imageUrls.length) % imageUrls.length)}
        ><ChevronLeft size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className="community-post-gallery-arrow next"
          aria-label={labels.next}
          onClick={() => setActiveIndex((current) => (Math.min(current, imageUrls.length - 1) + 1) % imageUrls.length)}
        ><ChevronRight size={20} aria-hidden="true" /></button>
        <span className="community-post-gallery-counter" aria-live="polite">{labels.slide} {index + 1} {labels.of} {imageUrls.length}</span>
      </>}
    </div>
    {imageUrls.length > 1 && <div className="community-post-gallery-dots" role="group" aria-label={language === 'en' ? 'Choose a slide' : language === 'de' ? 'Folie auswählen' : 'Choisir une diapositive'}>
      {imageUrls.map((_, dotIndex) => <button
        type="button"
        key={dotIndex}
        className={dotIndex === index ? 'active' : ''}
        aria-label={`${labels.choose} ${dotIndex + 1}`}
        aria-current={dotIndex === index ? 'true' : undefined}
        onClick={() => setActiveIndex(dotIndex)}
      />)}
    </div>}
  </figure>
}
