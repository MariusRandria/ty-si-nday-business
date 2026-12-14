export type View = 'dashboard' | 'collaboration-home' | 'collaboration-requests' | 'collaboration-detail' | 'collaboration-closer-prospects' | 'collaboration-closer-accesses' | 'collaboration-closing-report' | 'collaboration-lost' | 'reports' | 'products' | 'quick-sales' | 'marketplace' | 'marketplace-cart' | 'prospects' | 'subscription' | 'community' | 'messages' | 'wallet' | 'commissions' | 'profile' | 'account-settings' | 'admin-dashboard' | 'admin-applications' | 'admin-reports' | 'admin-quick-sales' | 'admin-withdrawals' | 'admin-products' | 'admin-marketplace' | 'admin-prospects' | 'admin-subscriptions' | 'admin-settings' | 'admin-community' | 'admin-collaboration' | 'admin-signed-contracts' | 'admin-collaboration-team' | 'admin-security'

export type ReportNature = 'CONTACT' | 'RENDEZ_VOUS' | 'CONTRAT'
export type ReportType = 'LEAD' | 'PROVIDED_CONTACT' | 'FULL_CYCLE'

export type Report = {
  id: number
  companyName: string
  product: { title: string } | null
  customServiceDescription?: string | null
  status: string
  meetingAt: string
  interestLevel: string
  reportNature?: ReportNature
  reportType?: ReportType
  promoCode?: string | null
  contractSigned?: boolean
  commissionAmount?: number | null
  commissionEstimated?: boolean
}
