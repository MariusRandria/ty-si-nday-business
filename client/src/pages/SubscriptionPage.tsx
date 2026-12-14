import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, BadgeCheck, Building2, Clock3, CreditCard, ExternalLink, MapPin, Phone, ShieldCheck, Store, Upload } from 'lucide-react'
import api, { type SubscriptionOverview } from '../api/client'
import { LoadingState } from '../components/ui/LoadingState'
import { notify } from '../utils/toast'
import { useI18n } from '../i18n'
import { getIntlLocale, type Language } from '../utils/locale'
import './SubscriptionPage.css'

function dateLabel(value: string | null | undefined, language: Language) {
  return value ? new Date(value).toLocaleDateString(getIntlLocale(language), { day: 'numeric', month: 'long', year: 'numeric' }) : '—'
}

export default function SubscriptionPage({ onOpenProspects }: { onOpenProspects: () => void }) {
  const { language, t } = useI18n()
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null)
  const [reference, setReference] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    setOverview(await api.subscriptionOverview())
  }

  useEffect(() => {
    let active = true
    api.subscriptionOverview()
      .then((data) => { if (active) setOverview(data) })
      .catch((caught) => { if (active) setError(caught instanceof Error ? t(caught.message) : t('Impossible de charger votre abonnement.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [t])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!proof) {
      setError(t('Joignez le reçu ou la capture du paiement.'))
      return
    }
    if (proof.size > 5 * 1024 * 1024) {
      setError(t('Le justificatif ne doit pas dépasser 5 Mo.'))
      return
    }
    setSaving(true)
    setError('')
    try {
      const emailSent = await api.submitSubscription(reference, proof)
      setReference('')
      setProof(null)
      const input = document.getElementById('badge-payment-proof') as HTMLInputElement | null
      if (input) input.value = ''
      await refresh()
      notify(
        emailSent
          ? t('Demande envoyée. Un email de confirmation vous a été transmis.')
          : t('Demande enregistrée et en attente de vérification, mais l’email de confirmation n’a pas pu être envoyé.'),
        emailSent ? 'success' : 'info',
      )
    } catch (caught) {
      const message = caught instanceof Error ? t(caught.message) : t('Impossible d’envoyer la demande.')
      setError(message)
      notify(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState label={t('Chargement de votre badge abonné…')} variant="page" />

  const config = overview?.config
  const current = overview?.current
  const latest = overview?.latestRequest
  const pending = latest?.status === 'PENDING'

  return <div className="badge-subscription-page">
    <header className="page-heading badge-subscription-heading">
      <div className="badge-subscription-hero-copy"><p className="eyebrow">{t('BADGE ABONNÉ · ACCÈS AUX PROSPECTS')}</p><h1>{t('Faites avancer votre prospection, contact après contact.')}</h1><p className="intro">{t('Le badge vous donne accès aux contacts prospects partagés par l’administration et vous permet de publier vos produits sur la Marketplace. Préparez vos échanges, présentez votre offre et suivez vos commandes depuis votre espace vendeur.')}</p></div>
      <div className="badge-subscription-header-actions">
        <span className={`badge-subscription-status ${current ? 'active' : ''}`}>{current ? <><BadgeCheck size={18} /> {t('BADGE ACTIF')}</> : <><ShieldCheck size={18} /> {t('BADGE NON ACTIF')}</>}</span>
        {!current && !pending && config?.configured && <a className="primary-button badge-subscription-cta" href="#badge-payment">{t('Activer mon badge')} <ArrowRight size={16} aria-hidden="true" /></a>}
      </div>
    </header>

    {error && <div className="settings-error" role="alert">{error}</div>}

    {current && <section className="panel badge-active-panel">
      <span className="badge-status-icon"><BadgeCheck size={24} /></span>
      <div><span className="section-kicker">{t('ABONNEMENT EN COURS')}</span><h2>{t('Votre badge est actif')}</h2><p>{t('Valide jusqu’au')} <strong>{dateLabel(current.expiresAt, language)}</strong>. {t('Vous pouvez consulter les coordonnées et itinéraires des contacts partagés.')}</p></div>
      <button className="primary-button" type="button" onClick={onOpenProspects}>{t('Voir les prospects')} <ExternalLink size={16} /></button>
    </section>}

    {pending && <section className="panel badge-pending-panel" role="status"><Clock3 size={21} /><div><strong>{t('Demande en cours de vérification')}</strong><p>{t('Votre paiement de')} {latest.amount.toLocaleString(getIntlLocale(language))} Ar ({t('référence')} {latest.transactionRef}) {t('a été transmis. L’accès sera activé après confirmation par l’administration.')}</p></div></section>}

    {latest?.status === 'REJECTED' && <section className="panel badge-rejected-panel" role="alert"><strong>{t('La demande précédente n’a pas été validée.')}</strong><p>{latest.rejectionReason || t('Veuillez vérifier le paiement et transmettre une nouvelle demande.')}</p></section>}

    <section className="badge-subscription-grid">
      <article className="panel badge-benefits-panel">
        <span className="section-kicker">{t('LES AVANTAGES DU BADGE')}</span>
        <h2><BadgeCheck size={22} /> {t('Deux façons de faire avancer votre activité')}</h2>
        <p>{t('Un même badge pour accéder aux prospects et mettre vos produits en vente sur la Marketplace.')}</p>
        <div className="badge-benefit-list">
          <div className="badge-benefit-item"><span><Phone size={17} aria-hidden="true" /></span><div><strong>{t('Les coordonnées pour passer à l’action')}</strong><small>{t('Consultez les moyens de contact disponibles pour les entreprises partagées.')}</small></div></div>
          <div className="badge-benefit-item"><span><Store size={17} aria-hidden="true" /></span><div><strong>{t('Vendez vos produits sur la Marketplace')}</strong><small>{t('Publiez vos articles, gérez vos stocks et suivez les commandes dans votre espace vendeur.')}</small></div></div>
          <div className="badge-benefit-item"><span><Building2 size={17} aria-hidden="true" /></span><div><strong>{t('Un échange mieux préparé')}</strong><small>{t('Découvrez les informations disponibles sur l’entreprise avant de la contacter.')}</small></div></div>
          <div className="badge-benefit-item"><span><MapPin size={17} aria-hidden="true" /></span><div><strong>{t('Des visites plus faciles à organiser')}</strong><small>{t('Repérez l’emplacement de l’entreprise et préparez votre déplacement.')}</small></div></div>
        </div>
        <div className="badge-subscription-price">{config?.configured ? config.price.toLocaleString(getIntlLocale(language)) : t('À définir')} <small>{config?.configured ? 'Ar' : ''}</small></div>
        <p className="badge-duration">{t('Durée')} : {config?.configured ? t(config.durationDays > 1 ? '{days} jours' : '{days} jour').replace('{days}', String(config.durationDays)) : t('en attente de configuration')}</p>
        <p className="badge-renewal-note"><ShieldCheck size={15} aria-hidden="true" /> {t('Pas de renouvellement automatique : vous choisissez quand prolonger votre accès.')}</p>
      </article>

      <article className="panel badge-payment-panel" id="badge-payment">
        <span className="section-kicker">{t('VOTRE ACTIVATION, ÉTAPE PAR ÉTAPE')}</span>
        <h2><CreditCard size={21} /> {t(current ? 'Prolonger mon badge' : 'Obtenir mon badge')}</h2>
        {!config?.configured
          ? <p className="badge-config-notice">{t('Le tarif et les coordonnées de paiement ne sont pas encore configurés. L’administration pourra activer les demandes depuis les paramètres.')}</p>
          : <>
            <p className="badge-payment-intro">{t('Payez au numéro indiqué, puis envoyez la référence de transaction et le reçu. Après vérification par l’administration, vous pourrez consulter les contacts pendant la durée affichée.')}</p>
            <div className="badge-payment-destination"><span>{config.paymentOperator}</span><strong>{config.paymentNumber}</strong><small>{t('Au nom de')} {config.paymentName}</small><b>{config.price.toLocaleString(getIntlLocale(language))} Ar · {t(config.durationDays > 1 ? '{days} jours' : '{days} jour').replace('{days}', String(config.durationDays))}</b></div>
            {!pending && <form className="badge-payment-form" onSubmit={(event) => void submit(event)}>
              <label>{t('Référence de transaction')}<input required minLength={4} maxLength={150} value={reference} onChange={(event) => setReference(event.target.value)} placeholder={t('Ex. numéro de transaction')} /></label>
              <label className="badge-proof-field">{t('Reçu ou capture du paiement')} <small>{t('PDF, JPEG, PNG ou WebP · 5 Mo maximum')}</small>
                <span><Upload size={17} />{proof?.name ?? t('Choisir un justificatif')}</span>
                <input id="badge-payment-proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={(event) => setProof(event.target.files?.[0] ?? null)} />
              </label>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? t('Envoi en cours…') : t('Envoyer pour vérification')}</button>
            </form>}
          </>}
        <p className="badge-manual-review">{t('Le renouvellement est manuel. Le badge expiré ne donne plus accès aux prospects.')}</p>
      </article>
    </section>
  </div>
}
