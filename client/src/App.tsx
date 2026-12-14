import { lazy, useEffect, useState } from 'react'
import api, { API_ERROR_MESSAGE, ApiRequestError, type CollaborationSuppliedDeal } from './api/client'
const Sidebar = lazy(() => import('./components/layout/Sidebar'))
const Topbar = lazy(() => import('./components/layout/Topbar'))
const MobileBottomNav = lazy(() => import('./components/layout/MobileBottomNav'))
const NewReportModal = lazy(() => import('./components/reports/CreateReportModal'))
const CommunityPage = lazy(() => import('./pages/CommunityPage'))
const CommunityChat = lazy(() => import('./pages/CommunityChat'))
const ProspectsPage = lazy(() => import('./pages/ProspectsPage'))
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage'))
const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const QuickSalesPage = lazy(() => import('./pages/QuickSalesPage'))
const MarketplacePage = lazy(() => import('./pages/MarketplacePage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const DashboardPage = lazy(() => import('./pages/AgentPages').then(({ DashboardPage }) => ({ default: DashboardPage })))
const ProfilePage = lazy(() => import('./pages/AgentPages').then(({ ProfilePage }) => ({ default: ProfilePage })))
const AgentSettingsPage = lazy(() => import('./pages/AgentSettingsPage'))
const WalletPage = lazy(() => import('./pages/AgentPages').then(({ WalletPage }) => ({ default: WalletPage })))
const AdminSidebar = lazy(() => import('./components/layout/AdminSidebar'))
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardLivePage'))
const AdminApplicationsPage = lazy(() => import('./pages/admin/AdminApplicationsPage'))
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'))
const AdminQuickSalesPage = lazy(() => import('./pages/admin/AdminQuickSalesPage'))
const AdminWithdrawalsPage = lazy(() => import('./pages/admin/AdminWithdrawalsPage'))
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'))
const AdminMarketplacePage = lazy(() => import('./pages/admin/AdminMarketplacePage'))
const AdminProspectsPage = lazy(() => import('./pages/admin/AdminProspectsPage'))
const AdminSubscriptionsPage = lazy(() => import('./pages/admin/AdminSubscriptionsPage'))
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'))
const AdminCommunityPage = lazy(() => import('./pages/admin/AdminCommunityPage'))
const AdminCollaborationReviewPage = lazy(() => import('./pages/admin/AdminCollaborationReviewPage'))
const AdminSignedContractsPage = lazy(() => import('./pages/admin/AdminSignedContractsPage'))
const AdminCollaborationTeamPage = lazy(() => import('./pages/admin/AdminCollaborationTeamPage'))
const AdminTotpPage = lazy(() => import('./pages/admin/AdminTotpPage'))
import type { Report, View } from './types/report'
import type { MarketplaceCartLine } from './types/marketplace'
import type { SessionUser } from './api/client'
import { I18nProvider } from './i18n'
import { FeedbackCenter } from './components/ui/FeedbackCenter'
import { AgentPresenceProvider } from './components/ui/AgentPresenceProvider'
import { StartupLoadingScreen } from './components/ui/StartupLoadingScreen'
const AuthPage = lazy(() => import('./pages/AuthPage'))
const ActivateAccountPage = lazy(() => import('./pages/ActivateAccountPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const LegalPage = lazy(() => import('./pages/LegalPage'))
const CollaborationCommissionsPage = lazy(() => import('./pages/CollaborationCommissionsPage'))
const CollaborationSupplierHomePage = lazy(() => import('./pages/CollaborationSupplierHomePage'))
const CollaborationAccessRequestsPage = lazy(() => import('./pages/CollaborationAccessRequestsPage'))
const CollaborationSupplierDetailPage = lazy(() => import('./pages/CollaborationSupplierDetailPage'))
const CollaborationProspectsPage = lazy(() => import('./pages/CollaborationProspectsPage'))
const CollaborationCloserAccessesPage = lazy(() => import('./pages/CollaborationCloserAccessesPage'))
const CollaborationClosingReportPage = lazy(() => import('./pages/CollaborationClosingReportPage'))
const CollaborationLostPage = lazy(() => import('./pages/CollaborationLostPage'))
import ClientConfirmationPage from './pages/ClientConfirmationPage'
import './App.css'
import './console-redesign.css'
import './agent-portal-polish.css'

function readStoredUser(): SessionUser | null {
  try {
    const raw = window.localStorage.getItem('innovcom-user')
    return raw ? JSON.parse(raw) as SessionUser : null
  } catch {
    window.localStorage.removeItem('innovcom-user')
    window.localStorage.removeItem('innovcom-token')
    return null
  }
}

function getPortalFromLocation(): 'agent' | 'admin' {
  return window.location.port === '5175' || new URLSearchParams(window.location.search).get('portal') === 'admin' ? 'admin' : 'agent'
}

function isAdminRole(role?: string | null): boolean {
  return !!role && ['ADMIN', 'SUPER_ADMIN', 'SALES_REVIEWER', 'SALES_SIGNER'].includes(role)
}

function isSalesStaffRole(role: SessionUser['role']): boolean {
  return role === 'SALES_REVIEWER' || role === 'SALES_SIGNER'
}

function adminLandingView(role: SessionUser['role']): View {
  return isSalesStaffRole(role) ? 'admin-collaboration' : 'admin-dashboard'
}

function getInitialTheme(): 'light' | 'dark' {
  const savedTheme = window.localStorage.getItem('innovcom-theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function AuthenticatedApp() {
  const portal: 'agent' | 'admin' = getPortalFromLocation()
  const [passwordResetLink, setPasswordResetLink] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('passwordResetToken')
    return token ? { email: params.get('passwordResetEmail') ?? '', token } : null
  })
  const storedUser = readStoredUser()
  const storedIsAdmin = storedUser ? isAdminRole(storedUser.role) : false
  const initialIsAdmin = portal === 'admin' ? storedIsAdmin : false
  const [view, setView] = useState<View>(initialIsAdmin && storedUser ? adminLandingView(storedUser.role) : 'community')
  const [notificationTarget, setNotificationTarget] = useState<{ postId?: number; conversationId?: number; dealId?: number } | null>(null)
  const [chatAgentTarget, setChatAgentTarget] = useState<number | null>(null)
  const [selectedCollaborationDeal, setSelectedCollaborationDeal] = useState<CollaborationSuppliedDeal | null>(null)
  const [selectedCollaborationDealId, setSelectedCollaborationDealId] = useState<number | null>(null)
  const [selectedCloserDealStatus, setSelectedCloserDealStatus] = useState<string | null>(null)
  const [pendingRequestCount, setPendingRequestCount] = useState(0)
  const [messageUnreadCount, setMessageUnreadCount] = useState(0)
  const [marketplaceCart, setMarketplaceCart] = useState<MarketplaceCartLine[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [apiOnline, setApiOnline] = useState(false)
  const [startupPending, setStartupPending] = useState(true)
  const [startupOffline, setStartupOffline] = useState(false)
  const [showNewReport, setShowNewReport] = useState(false)
  const [session, setSession] = useState<{ token: string; user: SessionUser } | null>(() => {
    const token = window.localStorage.getItem('innovcom-token')
    const user = readStoredUser()
    if (!token || !user) return null
    const userIsAdmin = isAdminRole(user.role)
    return (portal === 'admin') === userIsAdmin ? { token, user } : null
  })
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme)
  const reloadReports = () => api.reports().then(setReports).catch(() => undefined)
  useEffect(() => {
    if (!mobileNavOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = ''
    }
  }, [mobileNavOpen])
  const navigate = (nextView: View) => {
    setNotificationTarget(null)
    setChatAgentTarget(null)
    if (!['collaboration-detail', 'collaboration-closing-report', 'collaboration-lost'].includes(nextView)) {
      setSelectedCollaborationDeal(null)
      setSelectedCollaborationDealId(null)
      setSelectedCloserDealStatus(null)
    }
    setView(nextView)
    setMobileNavOpen(false)
  }
  const openChatWithAgent = (agentId: number) => {
    setNotificationTarget(null)
    setChatAgentTarget(agentId)
    setView('messages')
    setMobileNavOpen(false)
  }
  const openCollaborationDeal = (dealId: number, deal: CollaborationSuppliedDeal | null = null) => {
    setNotificationTarget(null)
    setSelectedCollaborationDealId(dealId)
    setSelectedCollaborationDeal(deal)
    setSelectedCloserDealStatus(null)
    setView('collaboration-detail')
    setMobileNavOpen(false)
  }
  const openCloserDealAction = (dealId: number, dealStatus: string, nextView: 'collaboration-closing-report' | 'collaboration-lost') => {
    setNotificationTarget(null)
    setSelectedCollaborationDeal(null)
    setSelectedCollaborationDealId(dealId)
    setSelectedCloserDealStatus(dealStatus)
    setView(nextView)
    setMobileNavOpen(false)
  }
  const toggleTheme = () => setTheme((current) => { const next = current === 'light' ? 'dark' : 'light'; window.localStorage.setItem('innovcom-theme', next); return next })
  const handleLogin = (token: string, user: SessionUser) => { const userIsAdmin = isAdminRole(user.role); if ((portal === 'admin') !== userIsAdmin) return false; window.localStorage.setItem('innovcom-token', token); window.localStorage.setItem('innovcom-user', JSON.stringify(user)); setSession({ token, user }); setIsAdmin(userIsAdmin); setPendingRequestCount(0); setView(userIsAdmin ? adminLandingView(user.role) : 'community'); return true }
  useEffect(() => {
    const user = readStoredUser()
    if (!user) return
    if ((portal === 'admin') !== isAdminRole(user.role)) {
      window.localStorage.removeItem('innovcom-token')
      window.localStorage.removeItem('innovcom-user')
      setSession(null)
      setIsAdmin(false)
      setView('community')
    }
  }, [portal])
  const sessionToken = session?.token
  useEffect(() => {
    if (!sessionToken || isAdmin) return
    let active = true
    let errorNotified = false
    const refresh = async () => {
      try {
        const requests = await api.collaborationPendingAccessRequests()
        if (active) {
          setPendingRequestCount(requests.length)
          errorNotified = false
        }
      } catch (caught) {
        if (!active) return
        if (caught instanceof ApiRequestError && caught.status === 401) {
          window.localStorage.removeItem('innovcom-token')
          window.localStorage.removeItem('innovcom-user')
          setSession(null)
          setIsAdmin(false)
          return
        }
        if (!errorNotified) {
          const message = caught instanceof ApiRequestError && caught.status === 429
            ? 'La mise à jour des demandes est temporairement limitée.'
            : 'Impossible d’actualiser le nombre de demandes en attente.'
          window.dispatchEvent(new CustomEvent('innovcom:toast', { detail: { message, tone: 'error' } }))
          errorNotified = true
        }
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 60_000)
    window.addEventListener('collaboration:requests-updated', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('collaboration:requests-updated', refresh)
    }
  }, [sessionToken, isAdmin])
  useEffect(() => {
    let active = true
    let finished = false
    let minimumDelayTimer: number | undefined
    const startedAt = performance.now()
    const minimumDuration = 450
    const maximumDuration = 3000
    const finishStartup = (offline = false) => {
      if (!active || finished) return
      finished = true
      if (offline) setStartupOffline(true)
      window.clearTimeout(maximumDelayTimer)
      const remaining = Math.max(0, minimumDuration - (performance.now() - startedAt))
      if (remaining === 0) {
        setStartupPending(false)
        return
      }
      minimumDelayTimer = window.setTimeout(() => {
        if (active) setStartupPending(false)
      }, remaining)
    }
    const maximumDelayTimer = window.setTimeout(() => finishStartup(true), maximumDuration)
    api.health().then((online) => {
      if (active) {
        setApiOnline(online)
        setStartupOffline(!online)
      }
    }).catch(() => {
      if (active) {
        setApiOnline(false)
        setStartupOffline(true)
      }
    }).finally(finishStartup)
    if (session) {
      api.reports().then(setReports).catch((caught) => {
        if (caught instanceof ApiRequestError && caught.status === 401) {
          window.localStorage.removeItem('innovcom-token')
          window.localStorage.removeItem('innovcom-user')
          setSession(null)
          setIsAdmin(false)
          return
        }
        const message = caught instanceof Error ? caught.message : 'Impossible de charger les rapports.'
        window.dispatchEvent(new CustomEvent('innovcom:toast', { detail: { message, tone: 'error' } }))
      })
    }
    return () => {
      active = false
      window.clearTimeout(maximumDelayTimer)
      if (minimumDelayTimer !== undefined) window.clearTimeout(minimumDelayTimer)
    }
  }, [session?.token])
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ view: View; postId?: number; conversationId?: number; dealId?: number }>).detail
      setNotificationTarget({ postId: detail.postId, conversationId: detail.conversationId, dealId: detail.dealId })
      setChatAgentTarget(null)
      if (detail.dealId) {
        setSelectedCollaborationDealId(detail.dealId)
        setSelectedCollaborationDeal(null)
      }
      setView(detail.view)
    }
    window.addEventListener('avanceo:open-notification', handler)
    return () => window.removeEventListener('avanceo:open-notification', handler)
  }, [])
  const visibleReports = reports
  if (passwordResetLink) {
    const returnToLogin = () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('passwordResetEmail')
      url.searchParams.delete('passwordResetToken')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
      setPasswordResetLink(null)
    }
    return <ResetPasswordPage email={passwordResetLink.email} token={passwordResetLink.token} onBackToLogin={returnToLogin} />
  }
  if (!session) {
    const params = new URLSearchParams(window.location.search)
    const activationToken = params.get('activationToken')
    if (activationToken) return <ActivateAccountPage email={params.get('activationEmail') ?? ''} token={activationToken} onLogin={handleLogin} />
    if (startupPending) return <StartupLoadingScreen theme={theme} />
    return <>
      {startupOffline && <div className="startup-offline-notice" role="alert">{API_ERROR_MESSAGE}</div>}
      <AuthPage onLogin={handleLogin} portal={portal} />
    </>
  }
  if (isAdmin) {
    const salesStaff = isSalesStaffRole(session.user.role)
    const adminPage = view === 'admin-dashboard' ? <AdminDashboardPage onNavigate={navigate} /> : view === 'admin-applications' ? <AdminApplicationsPage /> : view === 'admin-reports' ? <AdminReportsPage /> : view === 'admin-quick-sales' ? <AdminQuickSalesPage /> : view === 'admin-collaboration' ? <AdminCollaborationReviewPage userRole={session.user.role} /> : view === 'admin-signed-contracts' ? <AdminSignedContractsPage /> : view === 'admin-collaboration-team' ? <AdminCollaborationTeamPage /> : view === 'admin-security' ? <AdminTotpPage /> : view === 'admin-withdrawals' ? <AdminWithdrawalsPage /> : view === 'admin-products' ? <AdminProductsPage /> : view === 'admin-marketplace' ? <AdminMarketplacePage /> : view === 'admin-prospects' ? <AdminProspectsPage /> : view === 'admin-subscriptions' ? <AdminSubscriptionsPage /> : view === 'admin-community' ? <AdminCommunityPage /> : <AdminSettingsPage />
    return <div className={`app-shell theme-${theme} ${mobileNavOpen ? 'mobile-nav-open' : ''}`}><AdminSidebar view={view} userRole={session.user.role} onNavigate={navigate} mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} /><button className="mobile-nav-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setMobileNavOpen(false)} /><main className="main-content"><Topbar view={view} apiOnline={apiOnline} theme={theme} onToggleTheme={toggleTheme} user={session.user} onNavigate={navigate} onMobileMenu={() => setMobileNavOpen(true)} messageUnread={messageUnreadCount} onMessageUnreadChange={setMessageUnreadCount} /><div className="content-wrap">{adminPage}</div></main>{!salesStaff && <MobileBottomNav admin view={view} onNavigate={navigate} />}<FeedbackCenter /></div>
  }
  const page = view === 'collaboration-home'
    ? <CollaborationSupplierHomePage onOpenDeal={(deal) => openCollaborationDeal(deal.dealId, deal)} onOpenRequests={() => navigate('collaboration-requests')} pendingRequestCount={pendingRequestCount} />
    : view === 'collaboration-requests'
      ? <CollaborationAccessRequestsPage onOpenDeal={(dealId) => openCollaborationDeal(dealId)} onPendingCountChange={setPendingRequestCount} />
      : view === 'collaboration-detail' && selectedCollaborationDealId !== null
        ? <CollaborationSupplierDetailPage dealId={selectedCollaborationDealId} initialDeal={selectedCollaborationDeal} onBack={() => navigate('collaboration-home')} />
        : view === 'collaboration-closer-prospects'
          ? <CollaborationProspectsPage />
          : view === 'collaboration-closer-accesses'
            ? <CollaborationCloserAccessesPage
              onOpenReport={(deal) => openCloserDealAction(deal.dealId, deal.dealStatus, 'collaboration-closing-report')}
              onDeclareLost={(deal) => openCloserDealAction(deal.dealId, deal.dealStatus, 'collaboration-lost')}
            />
            : view === 'collaboration-closing-report' && selectedCollaborationDealId !== null
            ? <CollaborationClosingReportPage dealId={selectedCollaborationDealId} dealStatus={selectedCloserDealStatus ?? 'IN_PROGRESS'} onBack={() => navigate('collaboration-closer-accesses')} onDeclareLost={() => navigate('collaboration-lost')} />
            : view === 'collaboration-lost' && selectedCollaborationDealId !== null
              ? <CollaborationLostPage dealId={selectedCollaborationDealId} onBack={() => navigate('collaboration-closing-report')} onComplete={() => navigate('collaboration-closer-accesses')} />
        : view === 'dashboard'
    ? <DashboardPage reports={visibleReports} user={session.user} onNewReport={() => setShowNewReport(true)} onViewReports={() => navigate('reports')} onViewQuickSales={() => navigate('quick-sales')} />
    : view === 'reports'
      ? <ReportsPage reports={visibleReports} onNewReport={() => setShowNewReport(true)} />
        : view === 'products' ? <ProductsPage /> : view === 'quick-sales' ? <QuickSalesPage /> : view === 'marketplace' || view === 'marketplace-cart' ? <MarketplacePage view={view} cart={marketplaceCart} setCart={setMarketplaceCart} onNavigate={navigate} /> : view === 'prospects' ? <ProspectsPage onSubscribe={() => navigate('subscription')} /> : view === 'subscription' ? <SubscriptionPage onOpenProspects={() => navigate('prospects')} /> : view === 'community' ? <CommunityPage onOpenChat={(agentId) => agentId === undefined ? navigate('messages') : openChatWithAgent(agentId)} onOpenAccessRequests={() => navigate('collaboration-requests')} focusPostId={notificationTarget?.postId} currentUserId={session.user.id} /> : view === 'messages' ? <CommunityChat currentUserId={session.user.id} initialConversationId={notificationTarget?.conversationId} initialAgentId={chatAgentTarget ?? undefined} />         : view === 'wallet' ? <WalletPage /> : view === 'commissions' ? <CollaborationCommissionsPage /> : view === 'account-settings' ? <AgentSettingsPage user={session.user} theme={theme} onToggleTheme={toggleTheme} /> : <ProfilePage user={session.user} onUserUpdate={(user) => { window.localStorage.setItem('innovcom-user', JSON.stringify(user)); setSession((current) => current ? { ...current, user } : current) }} />
  return (
    <AgentPresenceProvider userId={session.user.id} token={session.token}>
      <div className={`app-shell agent-portal-shell theme-${theme} ${view === 'messages' ? 'messages-view' : ''} ${mobileNavOpen ? 'mobile-nav-open' : ''}`}>
        <Sidebar view={view} onNavigate={navigate} mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} user={session.user} />
        <button className="mobile-nav-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setMobileNavOpen(false)} />
        <main className="main-content">
          <Topbar
            view={view}
            apiOnline={apiOnline}
            theme={theme}
            onToggleTheme={toggleTheme}
            user={session.user}
            onNavigate={navigate}
            onOpenChatWithAgent={openChatWithAgent}
            onMobileMenu={() => setMobileNavOpen(true)}
            messageUnread={messageUnreadCount}
            onMessageUnreadChange={setMessageUnreadCount}
            cartCount={marketplaceCart.reduce((total, item) => total + item.quantity, 0)}
            pendingRequestCount={pendingRequestCount}
          />
          <div className="content-wrap">{page}</div>
        </main>
        <MobileBottomNav admin={false} view={view} onNavigate={navigate} pendingRequestCount={pendingRequestCount} />
        {showNewReport && <NewReportModal user={session.user} onClose={() => setShowNewReport(false)} onSaved={reloadReports} />}
        <FeedbackCenter />
      </div>
    </AgentPresenceProvider>
  )
}

export default function App() {
  const path = window.location.pathname
  const legalPath = path.replace(/\/+$/, '') || '/'
  if (legalPath === '/politique-de-confidentialite') return <LegalPage document="privacy" />
  if (legalPath === '/conditions-generales-utilisation') return <LegalPage document="terms" />
  if (path === '/confirmation-client' || path.startsWith('/confirmation-client/')) {
    return <ClientConfirmationPage confirmationToken={path.match(/^\/confirmation-client\/([A-Za-z0-9_-]{32})\/?$/)?.[1] ?? null} />
  }
  const app = <AuthenticatedApp />
  return getPortalFromLocation() === 'agent' ? <I18nProvider>{app}</I18nProvider> : app
}
