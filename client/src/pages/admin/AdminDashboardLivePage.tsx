import { useEffect, useState, type ReactNode } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  Handshake,
  MessageCircle,
  Package,
  RefreshCw,
  ShoppingBag,
  UsersRound,
  WalletCards,
} from 'lucide-react'
import api, { type AdminDashboardData } from '../../api/client'
import type { View } from '../../types/report'
import './AdminDashboardLivePage.css'

type DashboardPeriod = 7 | 30 | 90
type DashboardSeries<T extends { date: string }> = { key: keyof T & string; label: string; color: string }[]

const periods: DashboardPeriod[] = [7, 30, 90]

const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const compactFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })

function formatCurrency(value: number) {
  return `${numberFormat.format(value)} Ar`
}

function formatCompactCurrency(value: number) {
  return `${compactFormat.format(value)} Ar`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(`${value}T12:00:00`))
}

function readableStatus(value: string) {
  const known: Record<string, string> = {
    A_COMPLETER: 'À compléter',
    A_CONFIRMER: 'À confirmer',
    ACCEPTEE: 'Acceptée',
    APPROUVE: 'Approuvé',
    ARCHIVEE: 'Archivée',
    BROUILLON: 'Brouillon',
    EN_EXAMEN: 'En examen',
    EN_LIGNE: 'En ligne',
    EN_VERIFICATION: 'En vérification',
    PAYE: 'Payé',
    RECUE: 'Reçue',
    REFUSEE: 'Refusée',
    SOUMIS: 'Soumis',
  }
  return known[value] ?? value.replace(/_/g, ' ').toLocaleLowerCase('fr')
}

export default function AdminDashboardLivePage({ onNavigate }: { onNavigate: (view: View) => void }) {
  const [stats, setStats] = useState<AdminDashboardData | null>(null)
  const [period, setPeriod] = useState<DashboardPeriod>(30)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  useEffect(() => {
    let active = true
    let requestInFlight = false
    const load = async () => {
      if (requestInFlight) return
      requestInFlight = true
      setRefreshing(true)
      try {
        const data = await api.adminDashboard(period)
        if (active) {
          setStats(data)
          setError('')
          setLastUpdated(new Date())
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Impossible de charger le tableau de bord.')
      } finally {
        requestInFlight = false
        if (active) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    void load()
    const intervalId = window.setInterval(() => { void load() }, 60_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [period, refreshVersion])

  const navigate = (view: string) => onNavigate(view as View)
  const cards = stats ? [
    { label: 'Agents actifs', value: numberFormat.format(stats.activeAgents), note: `+${numberFormat.format(stats.periodStats.newAgents)} nouveaux sur la période`, icon: <UsersRound />, tone: 'violet', view: 'admin-applications' },
    { label: 'Candidatures reçues', value: numberFormat.format(stats.periodStats.applications), note: `${numberFormat.format(stats.pendingApplications)} à examiner`, icon: <CheckCircle2 />, tone: 'cyan', view: 'admin-applications' },
    { label: 'Rapports déclarés', value: numberFormat.format(stats.periodStats.reports), note: `${numberFormat.format(stats.pendingReports)} à examiner`, icon: <FileText />, tone: 'blue', view: 'admin-reports' },
    { label: 'Collaborations', value: numberFormat.format(stats.periodStats.collaborations), note: 'Dossiers déclarés', icon: <Handshake />, tone: 'teal', view: 'admin-collaboration' },
    { label: 'Commandes boutique', value: numberFormat.format(stats.periodStats.orders), note: `${numberFormat.format(stats.pendingOrders)} paiements à vérifier`, icon: <ShoppingBag />, tone: 'amber', view: 'admin-marketplace' },
    { label: 'Vues du catalogue', value: numberFormat.format(stats.periodStats.catalogViews), note: 'Consultations des offres', icon: <Eye />, tone: 'indigo', view: 'admin-products' },
    { label: 'Actions communautaires', value: numberFormat.format(stats.periodStats.communityActions), note: 'Publications, commentaires et réactions', icon: <MessageCircle />, tone: 'rose', view: 'admin-community' },
    { label: 'Messages échangés', value: numberFormat.format(stats.periodStats.messages), note: 'Messages non supprimés', icon: <Activity />, tone: 'cyan', view: 'admin-community' },
    { label: 'Versements aux agents', value: formatCurrency(stats.periodStats.paidToAgents), note: `${formatCurrency(stats.totalPaid)} de retraits payés au total`, icon: <WalletCards />, tone: 'gold', view: 'admin-withdrawals' },
  ] : []

  const activitySeries: DashboardSeries<AdminDashboardData['activityTrend'][number]> = [
    { key: 'agents', label: 'Nouveaux agents', color: '#8b73ef' },
    { key: 'applications', label: 'Candidatures', color: '#4f9cf5' },
    { key: 'reports', label: 'Rapports', color: '#12b8a6' },
    { key: 'collaborations', label: 'Collaborations', color: '#f0a94f' },
    { key: 'orders', label: 'Commandes', color: '#ee7094' },
    { key: 'community', label: 'Communauté', color: '#be75d5' },
  ]
  const engagementSeries: DashboardSeries<AdminDashboardData['engagementTrend'][number]> = [
    { key: 'catalogViews', label: 'Vues catalogue', color: '#4f9cf5' },
    { key: 'messages', label: 'Messages', color: '#8b73ef' },
    { key: 'reactions', label: 'Réactions communauté', color: '#ee7094' },
  ]
  const financeSeries: DashboardSeries<AdminDashboardData['financeTrend'][number]> = [
    { key: 'commissions', label: 'Commissions', color: '#8b73ef' },
    { key: 'withdrawals', label: 'Retraits agents', color: '#12b8a6' },
    { key: 'marketplace', label: 'Ventes boutique', color: '#f0a94f' },
  ]

  const pendingTotal = stats
    ? stats.pendingApplications + stats.pendingReports + stats.pendingWithdrawals + stats.pendingSubscriptions + stats.pendingOrders + stats.openContentReports
    : null
  const periodLabel = period === 7 ? '7 derniers jours' : period === 30 ? '30 derniers jours' : '90 derniers jours'

  return <div className="admin-analytics">
    <section className="admin-analytics-hero">
      <div className="admin-analytics-hero-copy">
        <p className="admin-analytics-eyebrow"><span className="admin-analytics-live-dot" /> CENTRE DE PILOTAGE · VUE GLOBALE</p>
        <h1>Bonjour, équipe InnovCom <span>✦</span></h1>
        <p>Un regard clair sur l’activité, la performance et les opérations de toute la plateforme.</p>
        <div className="admin-analytics-updated"><Clock3 size={14} />{lastUpdated ? `Mis à jour à ${lastUpdated.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Synchronisation des données…'}<span>· Actualisation automatique chaque minute</span></div>
      </div>
      <div className="admin-analytics-toolbar">
        <div className="admin-period-switch" role="group" aria-label="Période des statistiques">
          {periods.map((days) => <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)}>{days} j</button>)}
        </div>
        <button type="button" className="admin-analytics-refresh" onClick={() => setRefreshVersion((version) => version + 1)} disabled={refreshing} aria-label="Actualiser les statistiques">
          <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /> Actualiser
        </button>
      </div>
      <div className="admin-analytics-hero-orbit" aria-hidden="true"><i /><i /><i /></div>
    </section>

    {error && <div className="admin-analytics-error" role="alert"><AlertTriangle size={17} />{error}</div>}

    <section className="admin-analytics-section-heading">
      <div><p className="admin-analytics-kicker">INDICATEURS CLÉS</p><h2>La plateforme en un regard</h2></div>
      <span>{periodLabel}{stats ? ` · depuis le ${new Date(`${stats.periodStart}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''}</span>
    </section>
    <section className="admin-analytics-kpis" aria-label="Indicateurs clés">
      {stats ? cards.map((card) => <article className={`admin-analytics-kpi tone-${card.tone}`} key={card.label}>
        <div className="admin-analytics-kpi-top"><span className="admin-analytics-kpi-icon">{card.icon}</span><button type="button" aria-label={`Ouvrir ${card.label}`} onClick={() => navigate(card.view)}><ArrowUpRight size={17} /></button></div>
        <p>{card.label}</p><strong>{card.value}</strong><small>{card.note}</small>
      </article>) : Array.from({ length: 8 }, (_, index) => <div className="admin-analytics-kpi skeleton" key={index}><i /><i /><i /></div>)}
    </section>

    <section className="admin-analytics-chart-section">
      <div className="admin-analytics-section-heading">
        <div><p className="admin-analytics-kicker">TENDANCES MÉTIER</p><h2>Les mouvements de la plateforme</h2></div>
        <span><Activity size={14} /> Données agrégées par jour</span>
      </div>
      <div className="admin-analytics-chart-grid">
        <DashboardLineChart
          id="platform-activity"
          title="Activité opérationnelle"
          subtitle="Nouvelles entrées dans les principaux parcours"
          points={stats?.activityTrend ?? []}
          series={activitySeries}
          formatValue={(value) => numberFormat.format(value)}
          formatAxis={(value) => compactFormat.format(value)}
          loading={loading}
        />
        <DashboardLineChart
          id="platform-engagement"
          title="Engagement & visibilité"
          subtitle="Consultations, conversations et réactions"
          points={stats?.engagementTrend ?? []}
          series={engagementSeries}
          formatValue={(value) => numberFormat.format(value)}
          formatAxis={(value) => compactFormat.format(value)}
          loading={loading}
        />
        <DashboardLineChart
          id="platform-finance"
          title="Flux financiers confirmés"
          subtitle="Commissions, retraits et ventes boutique · Ariary"
          points={stats?.financeTrend ?? []}
          series={financeSeries}
          formatValue={formatCurrency}
          formatAxis={formatCompactCurrency}
          loading={loading}
        />
      </div>
    </section>

    <section className="admin-analytics-lower-grid">
      <section className="admin-analytics-operations">
        <div className="admin-analytics-section-heading">
          <div><p className="admin-analytics-kicker">CENTRE OPÉRATIONNEL</p><h2>À traiter maintenant</h2></div>
          <span className="admin-analytics-total-pending">{pendingTotal ?? '—'}</span>
        </div>
        <div className="admin-analytics-queue">
          <QueueItem label="Rapports à examiner" count={stats?.pendingReports} icon={<FileText />} color="blue" onClick={() => navigate('admin-reports')} />
          <QueueItem label="Candidatures reçues" count={stats?.pendingApplications} icon={<UsersRound />} color="violet" onClick={() => navigate('admin-applications')} />
          <QueueItem label="Retraits à traiter" count={stats?.pendingWithdrawals} icon={<WalletCards />} color="teal" onClick={() => navigate('admin-withdrawals')} />
          <QueueItem label="Demandes d’abonnement" count={stats?.pendingSubscriptions} icon={<CheckCircle2 />} color="gold" onClick={() => navigate('admin-subscriptions')} />
          <QueueItem label="Paiements boutique à vérifier" count={stats?.pendingOrders} icon={<ShoppingBag />} color="rose" onClick={() => navigate('admin-marketplace')} />
          <QueueItem label="Signalements communauté" count={stats?.openContentReports} icon={<MessageCircle />} color="indigo" onClick={() => navigate('admin-community')} />
        </div>
      </section>

      <section className="admin-analytics-portfolio">
        <div className="admin-analytics-section-heading">
          <div><p className="admin-analytics-kicker">SANTÉ DE L’ÉCOSYSTÈME</p><h2>Le pouls de la plateforme</h2></div>
          <BarChart3 size={18} />
        </div>
        {stats ? <div className="admin-analytics-pulse-list">
          <PulseMetric label="Agents actifs" value={stats.activeAgents} icon={<UsersRound />} caption="Comptes opérationnels" />
          <PulseMetric label="Nouveaux rapports" value={stats.periodStats.reports} icon={<FileText />} caption={`Sur ${periodLabel.toLocaleLowerCase('fr')}`} />
          <PulseMetric label="Commandes boutique" value={stats.periodStats.orders} icon={<Package />} caption={`${numberFormat.format(stats.pendingOrders)} paiement(s) en attente`} />
          <PulseMetric label="Volume boutique payé" value={formatCurrency(stats.periodStats.marketplacePaid)} icon={<ShoppingBag />} caption="Commandes confirmées sur la période" />
        </div> : <p className="admin-analytics-loading">{loading ? 'Calcul des indicateurs…' : 'Les indicateurs sont indisponibles.'}</p>}
        <div className="admin-analytics-privacy-note"><Activity size={14} />Les graphiques agrègent les actions métier enregistrées, sans exposer le contenu des messages privés.</div>
      </section>
    </section>

    <section className="admin-analytics-recent">
      <div className="admin-analytics-section-heading">
        <div><p className="admin-analytics-kicker">FIL D’ACTIVITÉ</p><h2>Les dernières opérations</h2></div>
        <span>{stats?.recentActivity.length ?? 0} événements récents</span>
      </div>
      {!stats ? <p className="admin-analytics-loading">{loading ? 'Chargement des opérations…' : 'Aucune opération à afficher.'}</p> : stats.recentActivity.length === 0
        ? <p className="admin-analytics-loading">Aucune opération enregistrée pour le moment.</p>
        : <div className="admin-analytics-timeline">{stats.recentActivity.map((item) => <button key={item.id} type="button" className="admin-analytics-event" onClick={() => navigate(item.view)}>
          <span className={`admin-analytics-event-icon event-${item.kind.toLocaleLowerCase('fr')}`}><EventIcon kind={item.kind} /></span>
          <span className="admin-analytics-event-copy"><strong>{item.title}</strong><small>{item.kind} · {item.detail}</small></span>
          <span className="admin-analytics-event-status">{readableStatus(item.status)}</span>
          <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
          <ArrowUpRight size={15} aria-hidden="true" />
        </button>)}</div>}
    </section>
  </div>
}

function DashboardLineChart<T extends { date: string }>({ id, title, subtitle, points, series, formatValue, formatAxis, loading }: {
  id: string
  title: string
  subtitle: string
  points: T[]
  series: DashboardSeries<T>
  formatValue: (value: number) => string
  formatAxis: (value: number) => string
  loading: boolean
}) {
  const [enabledSeries, setEnabledSeries] = useState<string[]>(() => series.map(({ key }) => key))
  const visibleSeries = series.filter(({ key }) => enabledSeries.includes(key))
  const values = points.flatMap((point) => visibleSeries.map(({ key }) => Number(point[key]) || 0))
  const maxValue = Math.max(1, ...values)
  const axisMaximum = Math.max(4, Math.ceil(maxValue / 4) * 4)
  const chart = { width: 840, height: 276, left: 58, right: 18, top: 16, bottom: 45 }
  const plotWidth = chart.width - chart.left - chart.right
  const plotHeight = chart.height - chart.top - chart.bottom
  const x = (index: number) => chart.left + (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth)
  const y = (value: number) => chart.top + plotHeight - (value / axisMaximum) * plotHeight
  const linePath = (key: keyof T & string) => {
    const coordinates = points.map((point, index) => ({ x: x(index), y: y(Number(point[key]) || 0) }))
    if (coordinates.length === 0) return ''
    return coordinates.slice(1).reduce((path, point, index) => {
      const previous = coordinates[index]
      const distance = point.x - previous.x
      return `${path} C ${previous.x + distance / 3} ${previous.y} ${point.x - distance / 3} ${point.y} ${point.x} ${point.y}`
    }, `M ${coordinates[0].x} ${coordinates[0].y}`)
  }
  const areaPath = (key: keyof T & string) => points.length ? `${linePath(key)} L ${x(points.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z` : ''
  const labelIndexes = new Set([0, points.length - 1, ...Array.from({ length: 3 }, (_, index) => Math.round(((index + 1) / 4) * (points.length - 1)))])
  const toggleSeries = (key: string) => setEnabledSeries((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])

  return <article className="admin-analytics-chart-card">
    <div className="admin-analytics-chart-heading"><div><h3>{title}</h3><p>{subtitle}</p></div><span className="admin-analytics-chart-range">{points.length} j</span></div>
    {points.length === 0
      ? loading
        ? <div className="admin-analytics-chart-skeleton"><i /><i /><i /></div>
        : <p className="admin-analytics-chart-empty">Les données de ce graphique sont indisponibles.</p>
      : <div className="admin-analytics-svg-wrap">
        <svg className="admin-analytics-svg" viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-labelledby={`${id}-chart-title`}>
          <title id={`${id}-chart-title`}>{title} sur la période sélectionnée</title>
          <defs><linearGradient id={`${id}-area-fill`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={visibleSeries[0]?.color ?? '#8b73ef'} stopOpacity=".17" /><stop offset="100%" stopColor={visibleSeries[0]?.color ?? '#8b73ef'} stopOpacity="0" /></linearGradient></defs>
          {[0, 1, 2, 3, 4].map((step) => {
            const value = axisMaximum * (1 - step / 4)
            const axisY = chart.top + plotHeight * (step / 4)
            return <g key={step}><line className="admin-analytics-grid-line" x1={chart.left} y1={axisY} x2={chart.width - chart.right} y2={axisY} /><text className="admin-analytics-axis-label" x={chart.left - 10} y={axisY + 4} textAnchor="end">{formatAxis(value)}</text></g>
          })}
          {visibleSeries[0] && <path d={areaPath(visibleSeries[0].key)} fill={`url(#${id}-area-fill)`} />}
          {visibleSeries.map((line) => <g key={line.key}>
            <path d={linePath(line.key)} fill="none" stroke={line.color} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {points.map((point, index) => <circle key={`${line.key}-${point.date}`} cx={x(index)} cy={y(Number(point[line.key]) || 0)} r="3" fill="var(--surface)" stroke={line.color} strokeWidth="2"><title>{`${formatDate(point.date)} · ${line.label}: ${formatValue(Number(point[line.key]) || 0)}`}</title></circle>)}
          </g>)}
          {points.map((point, index) => labelIndexes.has(index) && <text key={point.date} className="admin-analytics-axis-label date" x={x(index)} y={chart.height - 12} textAnchor="middle">{formatDate(point.date)}</text>)}
        </svg>
      </div>}
    <div className="admin-analytics-legend" aria-label={`Légende : ${title}`}>
      {series.map((line) => <button key={line.key} type="button" className={enabledSeries.includes(line.key) ? 'is-visible' : ''} aria-pressed={enabledSeries.includes(line.key)} onClick={() => toggleSeries(line.key)}><i style={{ backgroundColor: line.color }} />{line.label}</button>)}
    </div>
    {!loading && points.length > 0 && visibleSeries.length === 0 && <p className="admin-analytics-chart-empty">Activez au moins une série pour afficher la courbe.</p>}
  </article>
}

function QueueItem({ label, count, icon, color, onClick }: { label: string; count?: number; icon: ReactNode; color: string; onClick: () => void }) {
  return <button type="button" className="admin-analytics-queue-item" onClick={onClick}>
    <span className={`admin-analytics-queue-icon ${color}`}>{icon}</span><span>{label}</span><b>{count ?? '—'}</b><ArrowUpRight size={15} />
  </button>
}

function PulseMetric({ label, value, icon, caption }: { label: string; value: number | string; icon: ReactNode; caption: string }) {
  return <div className="admin-analytics-pulse">
    <span className="admin-analytics-pulse-icon">{icon}</span><div><span>{label}</span><small>{caption}</small></div><strong>{typeof value === 'number' ? numberFormat.format(value) : value}</strong>
  </div>
}

function EventIcon({ kind }: { kind: string }) {
  if (kind === 'Candidature') return <UsersRound size={17} />
  if (kind === 'Rapport') return <FileText size={17} />
  if (kind === 'Retrait') return <WalletCards size={17} />
  if (kind === 'Commande') return <ShoppingBag size={17} />
  if (kind === 'Collaboration') return <Handshake size={17} />
  return <Activity size={17} />
}
