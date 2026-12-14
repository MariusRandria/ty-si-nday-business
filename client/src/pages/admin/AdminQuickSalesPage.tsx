import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BadgeCheck, ClipboardList, CreditCard, RefreshCw, ShieldCheck, Truck } from 'lucide-react'
import api, { type MarketplacePaymentMethod, type QuickSale, type QuickSaleStatus } from '../../api/client'
import { AdminTotpCodeField } from '../../components/admin/AdminTotpCodeField'
import { Modal } from '../../components/ui/Modal'
import { LoadingState } from '../../components/ui/LoadingState'
import { confirmAction } from '../../utils/confirmation'
import { notify } from '../../utils/toast'
import './AdminQuickSalesPage.css'

const statusLabels: Record<QuickSaleStatus, string> = {
  NEW: 'À traiter',
  CONTACTED: 'Client contacté',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée et payée',
  CANCELLED: 'Annulée',
}

const paymentLabels: Record<MarketplacePaymentMethod, string> = {
  MVOLA: 'MVola',
  ORANGE_MONEY: 'Orange Money',
  AIRTEL_MONEY: 'Airtel Money',
  ESPECES: 'Espèces',
}

function formatAr(amount: string) {
  return `${BigInt(amount).toLocaleString('fr-FR')} Ar`
}

function agentName(sale: QuickSale) {
  const profile = sale.agent?.agentProfile
  return profile ? `${profile.firstName} ${profile.lastName}`.trim() : sale.agent?.email ?? `Agent #${sale.agent?.id ?? '—'}`
}

export default function AdminQuickSalesPage() {
  const [sales, setSales] = useState<QuickSale[]>([])
  const [filter, setFilter] = useState<'ALL' | QuickSaleStatus>('ALL')
  const [loading, setLoading] = useState(true)
  const [busySaleId, setBusySaleId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [completionSale, setCompletionSale] = useState<QuickSale | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<MarketplacePaymentMethod>('MVOLA')
  const [paymentReference, setPaymentReference] = useState('')
  const [totp, setTotp] = useState('')

  async function loadSales() {
    setError('')
    setSales(await api.adminQuickSales())
  }

  useEffect(() => {
    let active = true
    api.adminQuickSales()
      .then((loaded) => { if (active) setSales(loaded) })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Impossible de charger les ventes rapides.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const pendingCount = useMemo(() => sales.filter((sale) => ['NEW', 'CONTACTED', 'IN_PROGRESS'].includes(sale.status)).length, [sales])
  const awaitingPayment = useMemo(() => sales.filter((sale) => sale.status === 'IN_PROGRESS').length, [sales])
  const commissionTotal = useMemo(() => sales.filter((sale) => sale.commissionCredited).reduce((sum, sale) => sum + BigInt(sale.commissionAmount), 0n), [sales])
  const visibleSales = useMemo(() => filter === 'ALL' ? sales : sales.filter((sale) => sale.status === filter), [filter, sales])

  async function updateStatus(sale: QuickSale, status: QuickSaleStatus) {
    setBusySaleId(sale.id)
    setError('')
    try {
      const updated = await api.updateAdminQuickSale(sale.id, status)
      setSales((current) => current.map((item) => item.id === sale.id ? updated : item))
      notify(`Vente #${sale.id} : ${statusLabels[status].toLowerCase()}.`, 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de mettre à jour la vente.'
      setError(message)
      notify(message, 'error')
    } finally {
      setBusySaleId(null)
    }
  }

  async function cancelSale(sale: QuickSale) {
    const confirmed = await confirmAction({
      title: 'Annuler cette vente rapide ?',
      message: `La commande #${sale.id} sera clôturée sans commission.`,
      confirmLabel: 'Annuler la vente',
      className: 'admin-quick-sale-cancel-confirm',
    })
    if (confirmed) await updateStatus(sale, 'CANCELLED')
  }

  function openCompletion(sale: QuickSale) {
    setCompletionSale(sale)
    setPaymentMethod('MVOLA')
    setPaymentReference('')
    setTotp('')
    setError('')
  }

  function closeCompletion() {
    if (busySaleId !== null) return
    setCompletionSale(null)
    setError('')
  }

  async function completeSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!completionSale) return
    setBusySaleId(completionSale.id)
    setError('')
    try {
      const updated = await api.updateAdminQuickSale(
        completionSale.id,
        'COMPLETED',
        { paymentMethod, paymentReference: paymentReference.trim() },
        totp,
      )
      setSales((current) => current.map((sale) => sale.id === updated.id ? updated : sale))
      setCompletionSale(null)
      notify(`Vente #${updated.id} terminée. Commission créditée au portefeuille de ${agentName(updated)}.`, 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de finaliser la vente.'
      setError(message)
      notify(message, 'error')
    } finally {
      setBusySaleId(null)
    }
  }

  return (
    <div className="admin-quick-sales-page">
      <section className="page-heading admin-quick-sales-heading">
        <div><p className="eyebrow">TRAITEMENT DES COMMANDES</p><h1>Ventes rapides</h1><p className="intro">Contactez les clients, organisez la livraison ou l’intervention, puis confirmez le paiement réellement reçu.</p></div>
        <button type="button" className="outline-button" disabled={loading} onClick={() => { setLoading(true); void loadSales().catch((caught) => setError(caught instanceof Error ? caught.message : 'Actualisation impossible.')).finally(() => setLoading(false)) }}><RefreshCw size={15} /> Actualiser</button>
      </section>

      <section className="admin-quick-sales-summary" aria-label="Résumé des ventes rapides">
        <article><span>Ventes à traiter</span><strong>{loading ? '—' : pendingCount}</strong></article>
        <article><span>En cours de réalisation</span><strong>{loading ? '—' : awaitingPayment}</strong></article>
        <article><span>Commissions créditées</span><strong>{loading ? '—' : `${commissionTotal.toLocaleString('fr-FR')} Ar`}</strong></article>
      </section>

      {error && !completionSale && <p className="admin-quick-sales-error" role="alert">{error}</p>}
      <section className="panel admin-quick-sales-list">
        <div className="panel-heading"><div><span className="section-kicker">SUIVI ADMINISTRATIF</span><h2>Commandes déclarées par les agents</h2></div><select aria-label="Filtrer les ventes" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}><option value="ALL">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></div>
        {loading ? <LoadingState label="Chargement des ventes rapides…" variant="cards" /> : visibleSales.length === 0 ? <div className="admin-quick-sales-empty"><ClipboardList size={25} /><strong>Aucune vente dans cette liste.</strong><p>Les nouvelles commandes apparaîtront ici dès qu’un agent les aura déclarées.</p></div> : (
          <div className="admin-quick-sales-cards">{visibleSales.map((sale) => (
            <article className="admin-quick-sale-card" key={sale.id}>
              <header><div><span className="admin-quick-sale-reference">Vente #{sale.id}</span><span className={`quick-sale-status status-${sale.status.toLowerCase()}`}>{statusLabels[sale.status]}</span></div><time dateTime={sale.createdAt}>{new Date(sale.createdAt).toLocaleString('fr-FR')}</time></header>
              <div className="admin-quick-sale-columns">
                <section><span className="admin-quick-sale-kicker">OFFRE ET AGENT</span><strong>{sale.productTitle}</strong><p>{agentName(sale)} · {sale.agent?.agentProfile?.phone ?? sale.agent?.email}</p><p>{sale.quantity} × {formatAr(sale.unitPrice)} = <b>{formatAr(sale.totalAmount)}</b></p></section>
                <section><span className="admin-quick-sale-kicker">CLIENT</span><strong>{sale.customerName}</strong><p>{sale.customerPhone}{sale.customerEmail ? ` · ${sale.customerEmail}` : ''}</p><p>{sale.customerCity}{sale.deliveryAddress ? ` · ${sale.deliveryAddress}` : ''}</p>{sale.agentNote && <p className="admin-quick-sale-note">Note de l’agent : {sale.agentNote}</p>}</section>
              </div>
              <div className={`admin-quick-sale-commission${sale.commissionCredited ? ' is-credited' : ''}`}><span>{sale.commissionCredited ? <><BadgeCheck size={16} />Commission créditée au portefeuille</> : <><ShieldCheck size={16} />Commission en attente de vente réalisée et payée</>}</span><strong>{formatAr(sale.commissionAmount)}</strong>{!sale.commissionCredited && <small>{formatAr(sale.unitCommissionAmount)} × {sale.quantity} = commission totale</small>}</div>
              {sale.commissionCredited && <p className="admin-quick-sale-payment-note"><CreditCard size={14} />{sale.paymentMethod ? paymentLabels[sale.paymentMethod] : 'Mode non renseigné'} · Réf. {sale.paymentReference ?? '—'} · Paiement confirmé le {sale.paidAt ? new Date(sale.paidAt).toLocaleString('fr-FR') : '—'}</p>}
              <div className="admin-quick-sale-actions">
                {sale.status === 'NEW' && <button type="button" className="outline-button compact" disabled={busySaleId === sale.id} onClick={() => void updateStatus(sale, 'CONTACTED')}>{busySaleId === sale.id ? 'Mise à jour…' : 'Marquer client contacté'}</button>}
                {sale.status === 'CONTACTED' && <button type="button" className="outline-button compact" disabled={busySaleId === sale.id} onClick={() => void updateStatus(sale, 'IN_PROGRESS')}><Truck size={15} />{busySaleId === sale.id ? 'Mise à jour…' : 'Démarrer la préparation'}</button>}
                {sale.status === 'IN_PROGRESS' && <><button type="button" className="primary-button" disabled={busySaleId === sale.id} onClick={() => openCompletion(sale)}><BadgeCheck size={16} /> Confirmer livraison et paiement reçu</button><button type="button" className="reject-button" disabled={busySaleId === sale.id} onClick={() => void cancelSale(sale)}>Annuler</button></>}
                {(sale.status === 'NEW' || sale.status === 'CONTACTED') && <button type="button" className="reject-button" disabled={busySaleId === sale.id} onClick={() => void cancelSale(sale)}>Annuler</button>}
              </div>
              {sale.status === 'IN_PROGRESS' && <small className="admin-quick-sale-security-note">La confirmation exige le code TOTP de l’administrateur et crédite la commission en une seule opération.</small>}
            </article>
          ))}</div>
        )}
      </section>

      <Modal open={completionSale !== null} title="Confirmer la vente et créditer la commission" className="admin-quick-sale-completion-modal" onClose={closeCompletion} footer={<><button type="button" className="outline-button" disabled={busySaleId !== null} onClick={closeCompletion}>Annuler</button><button type="submit" form="admin-quick-sale-completion-form" className="primary-button" disabled={busySaleId !== null || totp.length !== 6}>{busySaleId !== null ? 'Confirmation…' : `Confirmer et créditer ${completionSale ? formatAr(completionSale.commissionAmount) : ''}`}</button></>}>
        {completionSale && <form id="admin-quick-sale-completion-form" className="admin-quick-sale-completion-form" onSubmit={(event) => void completeSale(event)}>
          <div className="admin-quick-sale-confirm-summary"><span><BadgeCheck size={19} /></span><div><strong>{completionSale.productTitle}</strong><small>{completionSale.customerName} · Vente #{completionSale.id}</small><small>Montant de la commande : {formatAr(completionSale.totalAmount)}</small><small>Commission : {formatAr(completionSale.unitCommissionAmount)} × {completionSale.quantity} = {formatAr(completionSale.commissionAmount)}</small></div></div>
          <p>En confirmant, vous attestez que la livraison ou prestation est réalisée et que Tisinday a effectivement reçu le paiement. La commission sera créditée immédiatement au portefeuille de l’agent.</p>
          {error && <p className="admin-quick-sales-error" role="alert">{error}</p>}
          <label>Mode de paiement reçu *<select required value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as MarketplacePaymentMethod)}>{Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Référence ou reçu de paiement *<input required minLength={3} maxLength={100} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Référence de transaction ou numéro de reçu" /></label>
          <AdminTotpCodeField label="Code administrateur" value={totp} onChange={setTotp} required />
        </form>}
      </Modal>
    </div>
  )
}
