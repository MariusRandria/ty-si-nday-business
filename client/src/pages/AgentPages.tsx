import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import api, { type AgentStats, type QuickSale, type SessionUser } from '../api/client'
import type { Report } from '../types/report'
import Metric from '../components/dashboard/Metric'
import ReportTable from '../components/reports/ReportTable'
import useCommissionAmounts from '../hooks/useCommissionAmounts'
import tySyNdayLogo from '../assets/LOGO.png'
import QRCode from 'qrcode'
import Swal from 'sweetalert2'
import { ArrowUpRight, BadgeCheck, Camera, Download, FilePlus2, Mail, MapPin, Phone, QrCode, ShoppingBag, WalletCards } from 'lucide-react'
import './AgentPages.css'
import { SubscriberBadge } from '../components/ui/SubscriberBadge'
import { AgentPresenceDot } from '../components/ui/AgentPresence'
import { useI18n } from '../i18n'
import { getIntlLocale, type Language } from '../utils/locale'

const money = (amount: number, language: Language = 'fr') => new Intl.NumberFormat(getIntlLocale(language)).format(amount)

type QuickSaleTrendPoint = {
  date: string
  orders: number
  units: number
  creditedCommission: number
  pendingCommission: number
}

type QuickSaleTrendKey = Exclude<keyof QuickSaleTrendPoint, 'date'>
type QuickSaleTrendSeries = { key: QuickSaleTrendKey; label: string; color: string }

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function buildQuickSaleTrend(sales: QuickSale[], days = 14): QuickSaleTrendPoint[] {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const points = Array.from({ length: days }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - days + index + 1)
    return {
      date: localDateKey(date),
      orders: 0,
      units: 0,
      creditedCommission: 0,
      pendingCommission: 0,
    }
  })
  const pointsByDate = new Map(points.map((point) => [point.date, point]))

  for (const sale of sales) {
    const createdAt = new Date(sale.createdAt)
    if (!Number.isNaN(createdAt.getTime())) {
      const createdPoint = pointsByDate.get(localDateKey(createdAt))
      if (createdPoint) {
        createdPoint.orders += 1
        createdPoint.units += sale.quantity
        if (!sale.commissionCredited && sale.status !== 'CANCELLED') {
          createdPoint.pendingCommission += Number(BigInt(sale.commissionAmount))
        }
      }
    }

    if (sale.commissionCredited && sale.paidAt) {
      const paidAt = new Date(sale.paidAt)
      if (!Number.isNaN(paidAt.getTime())) {
        const paidPoint = pointsByDate.get(localDateKey(paidAt))
        if (paidPoint) paidPoint.creditedCommission += Number(BigInt(sale.commissionAmount))
      }
    }
  }
  return points
}

function AgentTrendChart({ id, title, subtitle, points, series, language, formatValue, formatAxis, loading, unavailable, t }: {
  id: string
  title: string
  subtitle: string
  points: QuickSaleTrendPoint[]
  series: QuickSaleTrendSeries[]
  language: Language
  formatValue: (value: number) => string
  formatAxis: (value: number) => string
  loading: boolean
  unavailable: boolean
  t: (text: string) => string
}) {
  const values = points.flatMap((point) => series.map(({ key }) => point[key]))
  const axisMaximum = Math.max(4, Math.ceil(Math.max(0, ...values) / 4) * 4)
  const chart = { width: 820, height: 260, left: 66, right: 20, top: 20, bottom: 40 }
  const plotWidth = chart.width - chart.left - chart.right
  const plotHeight = chart.height - chart.top - chart.bottom
  const x = (index: number) => chart.left + (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth)
  const y = (value: number) => chart.top + plotHeight - (value / axisMaximum) * plotHeight
  const linePath = (key: QuickSaleTrendKey) => {
    const coordinates = points.map((point, index) => ({ x: x(index), y: y(point[key]) }))
    if (!coordinates.length) return ''
    return coordinates.slice(1).reduce((path, point, index) => {
      const previous = coordinates[index]
      const distance = point.x - previous.x
      return `${path} C ${previous.x + distance / 3} ${previous.y} ${point.x - distance / 3} ${point.y} ${point.x} ${point.y}`
    }, `M ${coordinates[0].x} ${coordinates[0].y}`)
  }
  const areaPath = (key: QuickSaleTrendKey) => points.length ? `${linePath(key)} L ${x(points.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z` : ''
  const labelIndexes = new Set([0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1])
  const hasData = values.some((value) => value > 0)

  return <article className="agent-trend-card">
    <header className="agent-trend-heading">
      <div><h3>{title}</h3><p>{subtitle}</p></div>
      <span>{t('14 derniers jours')}</span>
    </header>
    {loading
      ? <div className="agent-trend-loading" aria-hidden="true"><i /><i /><i /></div>
      : unavailable
        ? <p className="agent-trend-empty">{t('Les données des ventes rapides sont indisponibles pour le moment.')}</p>
        : <div className="agent-trend-chart-wrap">
          <svg className="agent-trend-chart" viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-labelledby={`${id}-title`}>
            <title id={`${id}-title`}>{title} · {t('14 derniers jours')}</title>
            <defs><linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={series[0]?.color ?? '#795bea'} stopOpacity=".22" /><stop offset="100%" stopColor={series[0]?.color ?? '#795bea'} stopOpacity="0" /></linearGradient></defs>
            {[0, 1, 2, 3, 4].map((step) => {
              const value = axisMaximum * (1 - step / 4)
              const axisY = chart.top + plotHeight * (step / 4)
              return <g key={step}><line className="agent-trend-grid-line" x1={chart.left} y1={axisY} x2={chart.width - chart.right} y2={axisY} /><text className="agent-trend-axis-label" x={chart.left - 10} y={axisY + 4} textAnchor="end">{formatAxis(value)}</text></g>
            })}
            {series[0] && <path d={areaPath(series[0].key)} fill={`url(#${id}-fill)`} />}
            {series.map((line) => <g key={line.key}>
              <path d={linePath(line.key)} fill="none" stroke={line.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {points.map((point, index) => <circle key={`${line.key}-${point.date}`} cx={x(index)} cy={y(point[line.key])} r="3.5" fill="var(--surface)" stroke={line.color} strokeWidth="2"><title>{`${new Intl.DateTimeFormat(getIntlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(`${point.date}T12:00:00`))} · ${line.label}: ${formatValue(point[line.key])}`}</title></circle>)}
            </g>)}
            {points.map((point, index) => labelIndexes.has(index) && <text key={point.date} className="agent-trend-axis-label agent-trend-date-label" x={x(index)} y={chart.height - 11} textAnchor="middle">{new Intl.DateTimeFormat(getIntlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(`${point.date}T12:00:00`))}</text>)}
          </svg>
        </div>}
    <div className="agent-trend-legend" aria-label={`${t('Légende')} : ${title}`}>
      {series.map((line) => <span key={line.key}><i style={{ backgroundColor: line.color }} />{line.label}</span>)}
    </div>
    {!loading && !unavailable && !hasData && <p className="agent-trend-no-data">{t('Les courbes se rempliront après vos premières ventes rapides.')}</p>}
    <footer><span><ArrowUpRight size={14} aria-hidden="true" />{t('Mis à jour avec vos commandes')}</span><ShoppingBag size={15} aria-hidden="true" /></footer>
  </article>
}

export function DashboardPage({ reports, user, onNewReport, onViewReports, onViewQuickSales }: { reports: Report[]; user: SessionUser; onNewReport: () => void; onViewReports: () => void; onViewQuickSales: () => void }) {
  const { language, t } = useI18n()
  const [stats, setStats] = useState<AgentStats | null>(null)
  const [statsError, setStatsError] = useState('')
  const [quickSales, setQuickSales] = useState<QuickSale[] | null>(null)
  const [quickSalesError, setQuickSalesError] = useState('')
  const commissionState = useCommissionAmounts()
  useEffect(() => {
    let active = true
    api.agentStats()
      .then((data) => { if (active) { setStats(data); setStatsError('') } })
      .catch((caught) => { if (active) setStatsError(caught instanceof Error ? t(caught.message) : t('Impossible de charger vos statistiques.')) })
    return () => { active = false }
  }, [user.id, t])
  useEffect(() => {
    let active = true
    api.quickSales()
      .then((data) => { if (active) { setQuickSales(data); setQuickSalesError('') } })
      .catch((caught) => { if (active) setQuickSalesError(caught instanceof Error ? t(caught.message) : t('Impossible de charger vos ventes rapides.')) })
    return () => { active = false }
  }, [user.id, t])
  const firstName = user.profile?.firstName || user.email.split('@')[0]
  const quickSaleTrend = useMemo(() => buildQuickSaleTrend(quickSales ?? []), [quickSales])
  const quickSaleSummary = useMemo(() => {
    if (!quickSales) return null
    const activeSales = quickSales.filter((sale) => sale.status !== 'CANCELLED')
    return {
      ordersDeclared: quickSales.length,
      ordersToFollow: activeSales.filter((sale) => sale.status === 'NEW' || sale.status === 'CONTACTED' || sale.status === 'IN_PROGRESS').length,
      unitsOrdered: activeSales.reduce((total, sale) => total + sale.quantity, 0),
      commissionCredited: activeSales.filter((sale) => sale.commissionCredited).reduce((total, sale) => total + Number(BigInt(sale.commissionAmount)), 0),
    }
  }, [quickSales])
  const locale = getIntlLocale(language)
  const formatCount = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)
  const formatMoneyAxis = (value: number) => `${new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value)} Ar`
  const volumeSeries: QuickSaleTrendSeries[] = [
    { key: 'orders', label: t('Commandes'), color: '#8870e8' },
    { key: 'units', label: t('Unités commandées'), color: '#35a984' },
  ]
  const commissionSeries: QuickSaleTrendSeries[] = [
    { key: 'creditedCommission', label: t('Créditées'), color: '#37a77a' },
    { key: 'pendingCommission', label: t('À confirmer'), color: '#c99545' },
  ]
  const statusRows = [
    { key: 'SOUMIS', label: t('En attente') },
    { key: 'VALIDE', label: t('Validé · à payer') },
    { key: 'PAYE', label: t('Payé') },
    { key: 'REJETE', label: t('Rejeté') },
  ]
  return <div className="agent-dashboard">
    <section className="welcome-row agent-dashboard-welcome"><div><p className="eyebrow">{t('ESPACE AGENT')}</p><h1>{t('')} {firstName} <span></span></h1><p className="intro">{t('Suivez vos rapports, commandes rapides et commissions depuis un seul tableau de bord.')}</p></div><button className="primary-button" onClick={onNewReport}><FilePlus2 size={17} aria-hidden="true" /> {t('Nouveau rapport')}</button></section>
    {statsError && <p className="settings-error" role="alert">{statsError}</p>}
    <section className="metric-grid agent-dashboard-metrics" aria-label={t('Indicateurs clés')}>
      <Metric label={t('Solde disponible')} value={stats ? money(stats.availableBalance, language) : '—'} suffix="Ar" note={t('Après retraits payés et en cours')} />
      <Metric label={t('Rapports en attente')} value={stats ? String(stats.pendingReports) : '—'} suffix={t('rapport(s)')} note={t('À traiter ou compléter')} />
      <Metric label={t('Total gagné')} value={stats ? money(stats.totalGains, language) : '—'} suffix="Ar" note={t('Rapports, ventes rapides et commissions de collaboration')} />
      <Metric label={t('Taux de validation')} value={stats ? String(stats.validationRate) : '—'} suffix="%" note={t('Sur les rapports examinés')} trend />
    </section>
    <section className="agent-commission-section agent-dashboard-commissions">
      <div className="panel-heading"><div><span className="section-kicker">{t('BARÈME DE SECOURS')}</span><h2>{t('Commissions des prestations sur mesure')}</h2><p>{t('Ce barème concerne les prestations sur mesure. En vente rapide, chaque offre indique sa commission par unité et sa quantité minimale.')}</p></div></div>
      {commissionState.status === 'error' && <p className="settings-error" role="alert">{t(commissionState.error)}</p>}
      {commissionState.status === 'ready' && commissionState.error && <p className="settings-error" role="alert">{t('Actualisation impossible :')} {t(commissionState.error)}. {t('Les derniers montants chargés restent affichés.')}</p>}
      <div className="agent-commission-grid">
        <Metric label={t('Apport de contact')} value={commissionState.status === 'ready' ? money(commissionState.amounts.LEAD, language) : '—'} suffix="Ar" note={t('Après signature du contrat')} />
        <Metric label={t('Vente d’un contact fourni')} value={commissionState.status === 'ready' ? money(commissionState.amounts.PROVIDED_CONTACT, language) : '—'} suffix="Ar" note={t('Après signature du contrat')} />
        <Metric label={t('Prospection + vente')} value={commissionState.status === 'ready' ? money(commissionState.amounts.FULL_CYCLE, language) : '—'} suffix="Ar" note={t('Type 1 + Type 2')} />
      </div>
    </section>
    <section className="panel agent-quick-sales-overview">
      <div className="agent-quick-sales-overview-heading">
        <div><span className="section-kicker">{t('VENTE RAPIDE')}</span><h2>{t('Suivi de mes commandes')}</h2><p>{t('La commission unitaire est multipliée par la quantité. Respectez le minimum indiqué pour chaque offre.')}</p></div>
        <button type="button" className="outline-button" onClick={onViewQuickSales}><ShoppingBag size={15} aria-hidden="true" />{t('Voir mes commandes')}</button>
      </div>
      {quickSalesError && <p className="settings-error" role="alert">{quickSalesError}</p>}
      <div className="agent-quick-sales-metrics">
        <article><span><ShoppingBag size={15} aria-hidden="true" />{t('Commandes à suivre')}</span><strong>{quickSaleSummary ? formatCount(quickSaleSummary.ordersToFollow) : '—'}</strong><small>{t('En attente ou en préparation')}</small></article>
        <article><span><ArrowUpRight size={15} aria-hidden="true" />{t('Commandes déclarées')}</span><strong>{quickSaleSummary ? formatCount(quickSaleSummary.ordersDeclared) : '—'}</strong><small>{t('Historique de vos commandes')}</small></article>
        <article><span><ShoppingBag size={15} aria-hidden="true" />{t('Unités commandées')}</span><strong>{quickSaleSummary ? formatCount(quickSaleSummary.unitsOrdered) : '—'}</strong><small>{t('Hors commandes annulées')}</small></article>
        <article><span><WalletCards size={15} aria-hidden="true" />{t('Commissions créditées')}</span><strong>{quickSaleSummary ? money(quickSaleSummary.commissionCredited, language) : '—'} <small>Ar</small></strong><small>{t('Ventes réalisées et paiements confirmés')}</small></article>
      </div>
    </section>
    <section className="agent-dashboard-trends" aria-label={t('Tendances des ventes rapides')}>
      <AgentTrendChart
        id="agent-quick-sale-volume"
        title={t('Volume des ventes rapides')}
        subtitle={t('Commandes et quantités déclarées au fil des jours.')}
        points={quickSaleTrend}
        series={volumeSeries}
        language={language}
        formatValue={formatCount}
        formatAxis={formatCount}
        loading={quickSales === null && !quickSalesError}
        unavailable={quickSales === null && Boolean(quickSalesError)}
        t={t}
      />
      <AgentTrendChart
        id="agent-quick-sale-commission"
        title={t('Commissions de vente rapide')}
        subtitle={t('Créditées après paiement confirmé ou encore à confirmer.')}
        points={quickSaleTrend}
        series={commissionSeries}
        language={language}
        formatValue={(value) => `${money(value, language)} Ar`}
        formatAxis={formatMoneyAxis}
        loading={quickSales === null && !quickSalesError}
        unavailable={quickSales === null && Boolean(quickSalesError)}
        t={t}
      />
    </section>
    <div className="dashboard-grid agent-dashboard-content">
      <section className="panel chart-panel agent-activity-panel"><div className="panel-heading"><div><span className="section-kicker">{t('MES RAPPORTS')}</span><h2>{t('État de mon activité')}</h2></div></div><div className="transaction-list">{statusRows.map(({ key, label }) => <div className="agent-activity-row" key={key}><span className={`agent-activity-dot is-${key.toLowerCase()}`} aria-hidden="true" /><strong>{label}</strong><b>{stats?.reportCounts[key] ?? '—'}</b></div>)}</div></section>
      <section className="panel reports-panel agent-reports-panel"><div className="panel-heading"><div><span className="section-kicker">{t('DERNIÈRES DÉMARCHES')}</span><h2>{t('Mes rapports récents')}</h2></div><button className="text-button" onClick={onViewReports}>{t('Tout voir')} <span>→</span></button></div>{reports.length ? <ReportTable reports={reports.slice(0, 5)} /> : <div className="empty-state">{t('Aucun rapport enregistré pour le moment.')}</div>}</section>
    </div>
  </div>
}

export function ProfilePage({ user, onUserUpdate }: { user: SessionUser; onUserUpdate: (user: SessionUser) => void }) {
  const { language, t } = useI18n()
  const fullName = [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ') || user.email
  const initials = fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  const phone = user.profile?.phone || ''
  const city = user.profile?.city || ''
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [badgeError, setBadgeError] = useState('')
  const [badgeStatusError, setBadgeStatusError] = useState('')
  const [isSubscriber, setIsSubscriber] = useState(false)
  const [badgeExpiresAt, setBadgeExpiresAt] = useState<number | null>(null)
  const [downloadingBadge, setDownloadingBadge] = useState(false)
  const [qrCode, setQrCode] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoMessage, setPhotoMessage] = useState('')
  const [photoError, setPhotoError] = useState('')

  useEffect(() => {
    let active = true
    const refreshSubscriberStatus = () => {
      api.subscriptionOverview()
        .then((overview) => {
          if (!active) return
          setIsSubscriber(Boolean(overview.current))
          setBadgeExpiresAt(overview.current?.expiresAt ? new Date(overview.current.expiresAt).getTime() : null)
          setBadgeStatusError('')
        })
        .catch((caught) => {
          if (active) setBadgeStatusError(caught instanceof Error ? t(caught.message) : t('Impossible de vérifier le statut du badge abonné.'))
        })
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshSubscriberStatus()
    }
    refreshSubscriberStatus()
    const refreshTimer = window.setInterval(refreshSubscriberStatus, 60_000)
    window.addEventListener('focus', refreshSubscriberStatus)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
      window.removeEventListener('focus', refreshSubscriberStatus)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [user.id, t])

  useEffect(() => {
    if (!isSubscriber || badgeExpiresAt === null) return
    const maxTimeout = 2_147_483_647
    let timer: number | undefined
    const checkExpiration = () => {
      const remaining = badgeExpiresAt - Date.now()
      if (remaining <= 0) {
        setIsSubscriber(false)
        return
      }
      timer = window.setTimeout(checkExpiration, Math.min(remaining, maxTimeout))
    }
    checkExpiration()
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [isSubscriber, badgeExpiresAt])

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setPhotoMessage('')
    setPhotoError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError(t('Choisissez une image JPEG, PNG ou WebP.'))
      input.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError(t('La photo ne doit pas dépasser 5 Mo.'))
      input.value = ''
      return
    }

    setUploadingPhoto(true)
    try {
      const updatedUser = await api.uploadProfilePhoto(file)
      onUserUpdate(updatedUser)
      setPhotoMessage('Votre photo de profil a été mise à jour.')
    } catch (caught) {
      setPhotoError(caught instanceof Error ? t(caught.message) : t('Impossible d’enregistrer la photo.'))
    } finally {
      setUploadingPhoto(false)
      input.value = ''
    }
  }

  useEffect(() => {
    let active = true
    QRCode.toDataURL(buildAgentVCard({ fullName, email: user.email, phone, city }), {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 280,
      color: { dark: '#3b176f', light: '#ffffff' },
    })
      .then((dataUrl) => { if (active) setQrCode(dataUrl) })
      .catch((caught: unknown) => {
        if (active) setBadgeError(caught instanceof Error ? t(caught.message) : t('Impossible de générer le QR code.'))
      })
    return () => { active = false }
  }, [fullName, user.email, phone, city, t])

  async function downloadBadge() {
    setBadgeError('')
    setDownloadingBadge(true)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 900
      canvas.height = 1400
      const context = canvas.getContext('2d')
      if (!context) throw new Error(t('Impossible de préparer le badge.'))

      const logo = new Image()
      logo.src = tySyNdayLogo
      await logo.decode()
      let portrait: HTMLImageElement | null = null
      if (user.profile?.imageUrl) {
        portrait = new Image()
        portrait.src = user.profile.imageUrl
        await portrait.decode()
      }
      const qrDataUrl = await QRCode.toDataURL(buildAgentVCard({ fullName, email: user.email, phone, city }), {
        errorCorrectionLevel: 'H',
        margin: 2,
        width: 360,
        color: { dark: '#3b176f', light: '#ffffff' },
      })
      const qrImage = new Image()
      qrImage.src = qrDataUrl
      await qrImage.decode()
      drawAgentBadge(context, logo, qrImage, portrait, { fullName, email: user.email, phone, city }, language)

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error(t('Impossible de générer le fichier PNG.'))

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `badge-${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (caught) {
      setBadgeError(caught instanceof Error ? t(caught.message) : t('Le téléchargement du badge a échoué.'))
    } finally {
      setDownloadingBadge(false)
    }
  }

  return <div className="agent-profile-page">
    <header className="agent-profile-header">
      <div>
        <p className="eyebrow">{t('MON ESPACE')}</p>
        <h1>{t('Mon profil')}</h1>
        <p className="intro">{t('Modifiez votre profil et vos coordonnées.')}</p>
      </div>
      <div className="agent-profile-header-meta">
        <span className={`agent-profile-status ${user.status === 'ACTIF' ? 'is-active' : ''}`}><i />{user.status === 'ACTIF' ? t('Compte actif') : t(user.status)}</span>
        <span className="agent-profile-member-id">{t('AGENT N°')} {String(user.id).padStart(5, '0')}</span>
      </div>
    </header>

    <div className="agent-profile-summary-grid">
      <section className="agent-profile-identity-card panel" aria-label={t('Identité professionnelle')}>
        <div className="agent-profile-brand">
          <img src={tySyNdayLogo} alt="" />
          <span>TY SY NDAY <small>BUSINESS</small></span>
        </div>
        <div className="agent-profile-person">
          <div className="agent-profile-photo">
            <div className="profile-large agent-profile-avatar">{user.profile?.imageUrl ? <img src={user.profile.imageUrl} alt={`${t('Photo de profil de')} ${fullName}`} /> : initials}<AgentPresenceDot userId={user.id} /></div>
            <button className="agent-profile-photo-action" type="button" onClick={() => photoInputRef.current?.click()} disabled={uploadingPhoto}>
              <Camera size={14} aria-hidden="true" />{uploadingPhoto ? t('Enregistrement...') : user.profile?.imageUrl ? t('Modifier la photo') : t('Ajouter une photo')}
            </button>
            <input ref={photoInputRef} className="profile-photo-input" type="file" aria-label={t('Choisir une photo de profil')} accept="image/jpeg,image/png,image/webp" onChange={(event) => void handlePhotoChange(event)} />
            {photoError && <p className="profile-photo-message is-error" role="alert">{photoError}</p>}
            {photoMessage && <p className="profile-photo-message is-success" role="status">{photoMessage}</p>}
          </div>
          <div className="agent-profile-person-copy">
            <p className="profile-overline">{t('AGENT COMMERCIAL')}</p>
            <h2><span className="profile-name-text">{fullName}</span>{isSubscriber && <SubscriberBadge />}</h2>
            <span className="agent-profile-team"><BadgeCheck size={16} aria-hidden="true" />{t('Membre de l’équipe')}</span>
            {badgeStatusError && <p className="agent-profile-feedback" role="status">{badgeStatusError}</p>}
          </div>
        </div>
      </section>

      <section className="agent-profile-contact-card panel" aria-labelledby="agent-profile-contact-title">
        <div className="agent-profile-section-heading">
          <span className="section-kicker">{t('MES COORDONNÉES')}</span>
          <h2 id="agent-profile-contact-title">{t('Informations professionnelles')}</h2>
          <p>{t('Ces coordonnées apparaissent sur votre profil.')}</p>
        </div>
        <div className="agent-profile-contact-list">
          <div className="profile-contact-item agent-profile-contact-item"><span className="profile-contact-icon"><Mail size={17} aria-hidden="true" /></span><span><small>{t('Email professionnel')}</small><strong>{user.email}</strong></span></div>
          <div className="profile-contact-item agent-profile-contact-item"><span className="profile-contact-icon"><Phone size={17} aria-hidden="true" /></span><span><small>{t('Téléphone')}</small><strong>{phone || t('Non renseigné')}</strong></span></div>
          <div className="profile-contact-item agent-profile-contact-item"><span className="profile-contact-icon"><MapPin size={17} aria-hidden="true" /></span><span><small>{t('Ville')}</small><strong>{city || t('Non renseignée')}</strong></span></div>
        </div>
      </section>
    </div>

    <section className="badge-generator panel agent-profile-badge">
      <div className="badge-generator-copy">
        <span className="badge-generator-icon"><QrCode size={21} aria-hidden="true" /></span>
        <p className="eyebrow">{t('VOTRE BADGE PROFESSIONNEL')}</p>
        <h2>{t('Votre badge professionnel')}</h2>
        <p>{t('Utilisez le QR code de votre badge pour partager vos coordonnées.')}</p>
        <div className="badge-generator-benefit"><BadgeCheck size={16} aria-hidden="true" /><span>{t('Vos coordonnées prêtes à être enregistrées en un scan')}</span></div>
        {badgeError && <p className="badge-generator-error" role="alert">{badgeError}</p>}
        <button className="primary-button" type="button" onClick={() => void downloadBadge()} disabled={downloadingBadge}>
          <Download size={17} aria-hidden="true" />{downloadingBadge ? t('Génération du badge...') : t('Télécharger mon badge')}
        </button>
      </div>
      <div className="badge-preview-wrap" aria-label={t('Aperçu du badge personnalisé')}>
        <article className="agent-badge">
          <div className="agent-badge-header">
            <div className="agent-badge-logo"><img src={tySyNdayLogo} alt="Ty sy Nday Business" /></div>
          </div>
          {user.profile?.imageUrl && <img className="agent-badge-portrait" src={user.profile.imageUrl} alt="" />}
          <div className="agent-badge-content">
            <span className="agent-badge-label">{t('ÉQUIPE')}</span>
            <strong className="agent-badge-name">{fullName}</strong>
            <span className="agent-badge-role">{t('Agent commercial')}</span>
            <div className="agent-badge-details">
              {phone && <span>☎ {phone}</span>}
              <span>✉ {user.email}</span>
              {city && <span>⌖ {city}</span>}
            </div>
            {qrCode && <div className="agent-badge-qr"><img src={qrCode} alt={t('QR code pour enregistrer les coordonnées de l’agent')} /><span>{t('Scanner pour enregistrer')}</span></div>}
          </div>
          <div className="agent-badge-footer">{t('À vos côtés pour vos projets')}</div>
        </article>
        <span className="badge-preview-caption">{t('APERÇU DE VOTRE BADGE')}</span>
      </div>
    </section>
  </div>
}

function drawAgentBadge(
  context: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  qrCode: HTMLImageElement,
  portrait: HTMLImageElement | null,
  details: { fullName: string; email: string; phone: string; city: string },
  language: Language,
) {
  const width = 900
  const height = 1400
  context.clearRect(0, 0, width, height)
  context.save()
  context.beginPath()
  context.roundRect(0, 0, width, height, 48)
  context.clip()

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  const header = context.createLinearGradient(0, 0, width, 380)
  header.addColorStop(0, '#c86be8')
  header.addColorStop(1, '#4f72ff')
  context.fillStyle = header
  context.fillRect(0, 0, width, 380)
  context.beginPath()
  context.moveTo(500, 0)
  context.lineTo(width, 0)
  context.lineTo(width, 310)
  context.lineTo(720, 245)
  context.closePath()
  context.fillStyle = 'rgba(255,255,255,0.12)'
  context.fill()

  context.fillStyle = '#ffffff'
  context.beginPath()
  context.roundRect(280, 75, 340, 340, 40)
  context.fill()
  context.drawImage(logo, 305, 100, 290, 290)

  if (portrait) {
    context.save()
    context.beginPath()
    context.arc(width / 2, 430, 64, 0, Math.PI * 2)
    context.fillStyle = '#ffffff'
    context.fill()
    context.beginPath()
    context.arc(width / 2, 430, 57, 0, Math.PI * 2)
    context.clip()
    context.drawImage(portrait, width / 2 - 57, 373, 114, 114)
    context.restore()
  }

  context.textAlign = 'center'
  context.fillStyle = '#4f72ff'
  context.font = '700 30px Arial'
  context.fillText(language === 'en' ? 'TEAM' : language === 'de' ? 'TEAM' : 'ÉQUIPE', width / 2, portrait ? 525 : 510)
  context.fillStyle = '#1e1b4b'
  drawFittedBadgeText(context, details.fullName, width / 2, portrait ? 595 : 580, 780, 68, 42, 'Manrope, sans-serif')
  context.fillStyle = '#6b7280'
  context.font = '28px Arial'
  context.fillText(language === 'en' ? 'Sales agent' : language === 'de' ? 'Vertriebsagent' : 'Agent commercial', width / 2, portrait ? 650 : 635)

  context.strokeStyle = '#e5e1fa'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(125, portrait ? 705 : 690)
  context.lineTo(775, portrait ? 705 : 690)
  context.stroke()

  const contactLines = [details.phone, details.email, details.city].filter(Boolean)
  context.fillStyle = '#37315f'
  context.font = '24px Arial'
  contactLines.forEach((line, index) => {
    drawFittedBadgeText(context, line, width / 2, (portrait ? 755 : 740) + index * 38, 740, 22, 16)
  })

  context.fillStyle = '#ffffff'
  context.beginPath()
  context.roundRect(335, portrait ? 870 : 855, 230, 230, 20)
  context.fill()
  context.drawImage(qrCode, 350, portrait ? 885 : 870, 200, 200)
  context.fillStyle = '#6b7280'
  context.font = '18px Arial'
  context.fillText(language === 'en' ? 'Scan to save' : language === 'de' ? 'Zum Speichern scannen' : 'Scanner pour enregistrer', width / 2, portrait ? 1125 : 1110)

  const footer = context.createLinearGradient(0, 1160, width, height)
  footer.addColorStop(0, '#c86be8')
  footer.addColorStop(1, '#4f72ff')
  context.beginPath()
  context.moveTo(0, 1210)
  context.bezierCurveTo(240, 1125, 550, 1300, width, 1140)
  context.lineTo(width, height)
  context.lineTo(0, height)
  context.closePath()
  context.fillStyle = footer
  context.fill()
  context.fillStyle = '#ffffff'
  context.font = 'italic 34px Arial'
  context.fillText(language === 'en' ? 'By your side on your projects' : language === 'de' ? 'An Ihrer Seite für Ihre Projekte' : 'À vos côtés pour vos projets', width / 2, 1320)
  context.restore()
}

function buildAgentVCard(details: { fullName: string; email: string; phone: string; city: string }) {
  const escapeValue = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1')
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeValue(details.fullName)}`,
    `N:${escapeValue(details.fullName)}`,
    'ORG:Ty sy Nday Business',
    `EMAIL;TYPE=WORK:${escapeValue(details.email)}`,
  ]
  if (details.phone) lines.push(`TEL;TYPE=WORK,VOICE:${escapeValue(details.phone)}`)
  if (details.city) lines.push(`ADR;TYPE=WORK:;;${escapeValue(details.city)}`)
  lines.push('END:VCARD')
  return lines.join('\r\n')
}

function drawFittedBadgeText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  initialSize: number,
  minimumSize: number,
  fontFamily = 'Arial',
) {
  let fontSize = initialSize
  context.fillStyle = '#3b176f'
  context.font = `800 ${fontSize}px ${fontFamily}`
  while (context.measureText(text).width > maxWidth && fontSize > minimumSize) {
    fontSize -= 1
    context.font = `800 ${fontSize}px ${fontFamily}`
  }
  context.fillText(text, x, y, maxWidth)
}

export function WalletPage() {
  const { language, t } = useI18n()
  const [stats, setStats] = useState<AgentStats | null>(null)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function refresh() { setStats(await api.agentStats()) }
  useEffect(() => { refresh().catch((caught) => setError(caught instanceof Error ? t(caught.message) : t('Impossible de charger le portefeuille.'))) }, [t])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      await api.createWithdrawal({ amount: Number(form.get('amount')), operator: String(form.get('operator')), phoneNumber: String(form.get('phoneNumber')) })
      setWithdrawOpen(false)
      setError('')
      void Swal.fire({
        icon: 'success',
        title: t('Demande envoyée'),
        text: t('Votre demande de retrait a été enregistrée et transmise à l’administration.'),
        confirmButtonText: t('Continuer'),
        width: '22rem',
        padding: '1rem',
        customClass: { popup: 'withdrawal-success-alert' },
      })
      try {
        await refresh()
      } catch {
        setError(t('Votre retrait est enregistré, mais le portefeuille n’a pas pu être actualisé. Rechargez la page pour voir le solde à jour.'))
      }
    } catch (caught) {
      setError(caught instanceof Error ? t(caught.message) : t('Impossible de créer la demande de retrait.'))
    } finally {
      setSaving(false)
    }
  }

  const history = [
    ...(stats?.transactions ?? []).map((item) => ({ id: `t-${item.id}`, type: 'transaction', amount: item.amount, label: item.note || (item.reportName ? `${t('Gain rapport :')} ${item.reportName}` : item.type === 'GAIN_VENTE_RAPIDE' ? t('Commission vente rapide') : t('Transaction')), createdAt: item.createdAt, status: item.type === 'GAIN_VENTE_RAPIDE' ? 'Gain vente rapide' : item.type })),
    ...(stats?.withdrawals ?? []).map((item) => ({ id: `w-${item.id}`, type: 'withdrawal', amount: -item.amount, label: `${t('Retrait')} ${item.operator} · ${item.phoneNumber}`, createdAt: item.createdAt, status: item.status })),
  ].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())

  return <>
    <section className="page-heading"><div><p className="eyebrow">{t('MES FINANCES')}</p><h1>{t('Portefeuille')}</h1><p className="intro">{t('Consultez votre solde et vos commissions. Vous pouvez demander un retrait à tout moment.')}</p></div><button className="primary-button" disabled={!stats || stats.availableBalance < stats.withdrawalMinimum} onClick={() => { setError(''); setWithdrawOpen(true) }}>{t('Demander un retrait')}</button></section>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="wallet-grid"><article className="wallet-balance"><span>{t('Solde disponible')}</span><strong>{stats ? money(stats.availableBalance, language) : '—'} <small>Ar</small></strong><p>{t('Après retraits en attente; minimum :')} {stats ? money(stats.withdrawalMinimum, language) : '—'} Ar</p></article><article className="metric"><span className="metric-label">{t('Retraits en attente')}</span><div className="metric-value"><strong>{stats ? money(stats.pendingWithdrawals, language) : '—'}</strong><small>Ar</small></div><span className="metric-note">{t('Demandés ou approuvés')}</span></article><article className="metric"><span className="metric-label">{t('Total retiré')}</span><div className="metric-value"><strong>{stats ? money(stats.totalWithdrawn, language) : '—'}</strong><small>Ar</small></div><span className="metric-note">{t('Paiements confirmés')}</span></article></div>
    <section className="panel reports-panel"><div className="panel-heading"><h2>{t('Historique du portefeuille')}</h2></div>{history.length ? <div className="transaction-list">{history.map((item) => <div key={item.id}><span className={`transaction-icon ${item.type === 'transaction' ? 'gain' : 'withdrawal'}`}>{item.type === 'transaction' ? '＋' : '↗'}</span><strong>{item.label}<small>{new Date(item.createdAt).toLocaleDateString(getIntlLocale(language))} · {t(item.status)}</small></strong><b className={item.amount >= 0 ? 'gain-text' : ''}>{item.amount > 0 ? '+' : ''}{money(item.amount, language)} Ar</b></div>)}</div> : <div className="empty-state">{t('Aucune transaction ni demande de retrait enregistrée.')}</div>}</section>
    {withdrawOpen && <div className="modal-backdrop withdrawal-modal-backdrop" onClick={() => { if (!saving) setWithdrawOpen(false) }}><form className="modal withdrawal-modal" role="dialog" aria-modal="true" aria-labelledby="withdrawal-modal-title" onSubmit={submit} onClick={(event) => event.stopPropagation()}><button type="button" className="modal-close" aria-label={t('Fermer la demande de retrait')} disabled={saving} onClick={() => setWithdrawOpen(false)}>×</button><p className="eyebrow">{t('PORTEFEUILLE')}</p><h2 id="withdrawal-modal-title">{t('Demander un retrait')}</h2><label>{t('Montant (Ar)')}<input name="amount" type="number" min={stats?.withdrawalMinimum ?? 1} max={stats?.availableBalance ?? 0} step="1" required /></label><label>{t('Opérateur')}<select name="operator" required><option value="MVola">MVola</option><option value="Orange Money">Orange Money</option><option value="Airtel Money">Airtel Money</option></select></label><label>{t('Numéro de paiement')}<input name="phoneNumber" type="tel" minLength={7} maxLength={30} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="outline-button" disabled={saving} onClick={() => setWithdrawOpen(false)}>{t('Annuler')}</button><button className="primary-button" disabled={saving}>{saving ? t('Envoi...') : t('Envoyer la demande')}</button></div></form></div>}
  </>
}