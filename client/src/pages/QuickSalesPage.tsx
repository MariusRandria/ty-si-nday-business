import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BadgeCheck, Check, ClipboardList, Plus, RefreshCw, Search, ShieldCheck, ShoppingBag, X } from 'lucide-react'
import api, { type CreateQuickSaleInput, type QuickSale, type QuickSaleProductOption } from '../api/client'
import { Modal } from '../components/ui/Modal'
import { notify } from '../utils/toast'
import { useI18n } from '../i18n'
import './QuickSalesPage.css'

type FormState = {
  customerName: string
  customerPhone: string
  customerEmail: string
  customerCity: string
  deliveryAddress: string
  agentNote: string
  quantity: string
}

const blankForm: FormState = {
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  customerCity: '',
  deliveryAddress: '',
  agentNote: '',
  quantity: '1',
}

const statusLabels: Record<QuickSale['status'], string> = {
  NEW: 'À traiter',
  CONTACTED: 'Client contacté',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée',
}

function formatAr(amount: string) {
  return `${BigInt(amount).toLocaleString('fr-FR')} Ar`
}

function normalizeHistorySearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR').replace(/\s+/g, ' ').trim()
}

export default function QuickSalesPage() {
  const { t } = useI18n()
  const [sales, setSales] = useState<QuickSale[]>([])
  const [historyQuery, setHistoryQuery] = useState('')
  const [historyStatus, setHistoryStatus] = useState<QuickSale['status'] | 'ALL'>('ALL')
  const [selectedProduct, setSelectedProduct] = useState<QuickSaleProductOption | null>(null)
  const [productSearch, setProductSearch] = useState('')
  const [productResults, setProductResults] = useState<QuickSaleProductOption[]>([])
  const [productCursor, setProductCursor] = useState<string | null>(null)
  const [hasMoreProducts, setHasMoreProducts] = useState(false)
  const [productPickerOpen, setProductPickerOpen] = useState(false)
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false)
  const [productError, setProductError] = useState('')
  const [form, setForm] = useState<FormState>(blankForm)
  const [requestToken, setRequestToken] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const productSearchRequest = useRef(0)

  async function loadPage() {
    setError('')
    setSales(await api.quickSales())
  }

  useEffect(() => {
    let active = true
    api.quickSales()
      .then((ownSales) => { if (active) setSales(ownSales) })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : t('Impossible de charger vos ventes rapides.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [t])

  useEffect(() => {
    if (!createOpen || selectedProduct || !productPickerOpen) return
    const requestId = ++productSearchRequest.current
    const query = productSearch.trim()
    setLoadingProducts(!query || Array.from(query).length >= 3)
    setProductResults([])
    setProductCursor(null)
    setHasMoreProducts(false)
    setLoadingMoreProducts(false)
    setProductError('')
    if (query && Array.from(query).length < 3) {
      setLoadingProducts(false)
      return
    }

    const timeout = window.setTimeout(() => {
      setLoadingProducts(true)
      api.quickSaleProductOptions(query)
        .then((page) => {
          if (productSearchRequest.current !== requestId) return
          setProductResults(page.items)
          setProductCursor(page.nextCursor)
          setHasMoreProducts(page.hasMore)
        })
        .catch((caught) => {
          if (productSearchRequest.current === requestId) {
            setProductResults([])
            setProductCursor(null)
            setHasMoreProducts(false)
            setProductError(caught instanceof Error ? t(caught.message) : t('Impossible de rechercher les offres rapides.'))
          }
        })
        .finally(() => {
          if (productSearchRequest.current === requestId) setLoadingProducts(false)
        })
    }, query ? 300 : 0)

    return () => {
      window.clearTimeout(timeout)
      if (productSearchRequest.current === requestId) productSearchRequest.current += 1
    }
  }, [createOpen, productPickerOpen, productSearch, selectedProduct, t])

  const pendingCount = useMemo(() => sales.filter((sale) => sale.status === 'NEW' || sale.status === 'CONTACTED' || sale.status === 'IN_PROGRESS').length, [sales])
  const filteredSales = useMemo(() => {
    const query = normalizeHistorySearch(historyQuery)
    const queryDigits = historyQuery.replace(/\D/g, '')
    return sales.filter((sale) => {
      if (historyStatus !== 'ALL' && sale.status !== historyStatus) return false
      if (!query) return true

      const createdAt = Date.parse(sale.createdAt)
      const createdDate = Number.isNaN(createdAt) ? null : new Date(createdAt)
      const searchableValues = [
        `#${sale.id}`,
        sale.id.toString(),
        sale.productTitle,
        sale.customerName,
        sale.customerPhone,
        sale.customerEmail ?? '',
        sale.customerCity,
        sale.deliveryAddress ?? '',
        sale.agentNote ?? '',
        t(statusLabels[sale.status]),
        sale.totalAmount,
        sale.unitPrice,
        sale.commissionAmount,
        sale.quantity.toString(),
        ...(createdDate ? [createdDate.toLocaleDateString('fr-FR'), createdDate.toISOString().slice(0, 10)] : []),
        sale.paymentReference ?? '',
      ]
      const matchesText = searchableValues.some((value) => normalizeHistorySearch(value).includes(query))
      const matchesPhone = queryDigits.length >= 3 && sale.customerPhone.replace(/\D/g, '').includes(queryDigits)
      const matchesAmounts = queryDigits.length > 0 && [
        sale.totalAmount,
        sale.unitPrice,
        sale.commissionAmount,
      ].some((amount) => amount.replace(/\D/g, '').includes(queryDigits))
      return matchesText || matchesPhone || matchesAmounts
    })
  }, [historyQuery, historyStatus, sales, t])
  const hasHistoryFilters = historyQuery.trim().length > 0 || historyStatus !== 'ALL'

  function clearHistoryFilters() {
    setHistoryQuery('')
    setHistoryStatus('ALL')
  }

  const requestedQuantity = Number(form.quantity)
  const estimatedCommission = selectedProduct
    && Number.isSafeInteger(requestedQuantity)
    && requestedQuantity >= selectedProduct.quickSaleMinQuantity
    && requestedQuantity <= 99
    ? BigInt(selectedProduct.fullCycleCommissionAmount) * BigInt(requestedQuantity)
    : null

  function openForm() {
    setError('')
    setForm({ ...blankForm })
    setSelectedProduct(null)
    setProductSearch('')
    setProductResults([])
    setProductCursor(null)
    setHasMoreProducts(false)
    setProductError('')
    setProductPickerOpen(true)
    setRequestToken(crypto.randomUUID())
    setCreateOpen(true)
  }

  function chooseProduct(product: QuickSaleProductOption) {
    setSelectedProduct(product)
    setForm((current) => ({ ...current, quantity: String(product.quickSaleMinQuantity) }))
    setProductSearch('')
    setProductResults([])
    setProductCursor(null)
    setHasMoreProducts(false)
    setProductPickerOpen(false)
    setProductError('')
  }

  async function loadMoreProducts() {
    if (!productCursor || loadingMoreProducts) return
    const requestId = productSearchRequest.current
    setLoadingMoreProducts(true)
    setProductError('')
    try {
      const page = await api.quickSaleProductOptions(productSearch.trim(), productCursor)
      if (productSearchRequest.current !== requestId) return
      setProductResults((current) => [...current, ...page.items])
      setProductCursor(page.nextCursor)
      setHasMoreProducts(page.hasMore)
    } catch (caught) {
      if (productSearchRequest.current === requestId) {
        setProductError(caught instanceof Error ? t(caught.message) : t('Impossible de charger plus d’offres.'))
      }
    } finally {
      if (productSearchRequest.current === requestId) setLoadingMoreProducts(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedProduct) {
      setError(t('Choisissez une offre disponible pour une vente rapide.'))
      setProductPickerOpen(true)
      window.requestAnimationFrame(() => document.getElementById('quick-sale-product-search')?.focus())
      return
    }
    const quantity = Number(form.quantity)
    if (!Number.isSafeInteger(quantity) || quantity < selectedProduct.quickSaleMinQuantity || quantity > 99) {
      setError(`${t('La quantité minimale pour cette offre est de')} ${selectedProduct.quickSaleMinQuantity}.`)
      return
    }
    setSaving(true)
    setError('')
    const input: CreateQuickSaleInput = {
      productId: selectedProduct.id,
      requestToken: requestToken || crypto.randomUUID(),
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim(),
      customerCity: form.customerCity.trim(),
      quantity,
      ...(form.customerEmail.trim() ? { customerEmail: form.customerEmail.trim() } : {}),
      ...(form.deliveryAddress.trim() ? { deliveryAddress: form.deliveryAddress.trim() } : {}),
      ...(form.agentNote.trim() ? { agentNote: form.agentNote.trim() } : {}),
    }
    try {
      const created = await api.createQuickSale(input)
      setSales((current) => current.some((sale) => sale.id === created.id) ? current : [created, ...current])
      setCreateOpen(false)
      setRequestToken('')
      setForm({ ...blankForm })
      setSelectedProduct(null)
      clearHistoryFilters()
      notify(t('Vente enregistrée. L’administration prend le relais.'), 'success')
    } catch (caught) {
      const message = caught instanceof Error ? t(caught.message) : t('Impossible d’enregistrer la vente.')
      setError(message)
      notify(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="quick-sales-page">
      <section className="page-heading quick-sales-heading">
        <div><p className="eyebrow">{t('SUIVI DES COMMANDES')}</p><h1>{t('Ventes rapides')}</h1><p className="intro">{t('Enregistrez une commande client. L’administration s’occupe de la suite et confirme la commission après la vente réalisée et payée.')}</p></div>
        <button type="button" className="primary-button quick-sales-new-button" disabled={loading} onClick={openForm}><Plus size={17} />{t('Nouvelle vente')}</button>
      </section>

      <section className="quick-sales-summary" aria-label={t('Résumé des ventes rapides')}>
        <article><span>{t('Ventes à traiter')}</span><strong>{loading ? '—' : pendingCount}</strong></article>
        <article><span>{t('Commissions créditées')}</span><strong>{loading ? '—' : sales.filter((sale) => sale.commissionCredited).length}</strong></article>
      </section>

      {error && !createOpen && <p className="quick-sales-error" role="alert">{error}</p>}
      <section className="panel quick-sales-list">
        <div className="panel-heading"><div><span className="section-kicker">{t('MES COMMANDES')}</span><h2>{t('Suivi de mes ventes')}</h2></div><button type="button" className="outline-button" disabled={loading} onClick={() => { setLoading(true); void loadPage().catch((caught) => setError(caught instanceof Error ? caught.message : t('Actualisation impossible.'))).finally(() => setLoading(false)) }}><RefreshCw size={15} />{t('Actualiser')}</button></div>
        {loading ? <div className="quick-sales-empty">{t('Chargement des ventes…')}</div> : sales.length === 0 ? (
          <div className="quick-sales-empty"><span><ShoppingBag size={24} /></span><strong>{t('Aucune vente rapide pour le moment')}</strong><p>{t('Enregistrez la première commande; elle apparaîtra ici pour son suivi.')}</p></div>
        ) : <>
          <div className="quick-sales-history-filters">
            <label className="quick-sales-history-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={historyQuery}
                onChange={(event) => setHistoryQuery(event.target.value)}
                aria-label={t('Rechercher dans l’historique')}
                placeholder={t('Client, téléphone, offre, référence, statut, montant ou date')}
              />
              {historyQuery && <button type="button" aria-label={t('Effacer la recherche')} onClick={() => setHistoryQuery('')}><X size={15} aria-hidden="true" /></button>}
            </label>
            <select aria-label={t('Filtrer par statut')} value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value as QuickSale['status'] | 'ALL')}>
              <option value="ALL">{t('Tous les statuts')}</option>
              {Object.entries(statusLabels).map(([status, label]) => <option key={status} value={status}>{t(label)}</option>)}
            </select>
            <span className="quick-sales-history-count" aria-live="polite">
              {filteredSales.length} {t(filteredSales.length === 1 ? 'vente affichée' : 'ventes affichées')}
            </span>
            {hasHistoryFilters && <button type="button" className="quick-sales-history-reset" onClick={clearHistoryFilters}><X size={14} aria-hidden="true" />{t('Réinitialiser')}</button>}
          </div>
          {filteredSales.length === 0 ? (
            <div className="quick-sales-empty quick-sales-filter-empty"><strong>{t('Aucune vente ne correspond à ces filtres.')}</strong><button type="button" className="outline-button compact" onClick={clearHistoryFilters}>{t('Réinitialiser les filtres')}</button></div>
          ) : <div className="quick-sales-cards">{filteredSales.map((sale) => (
            <article className="quick-sale-card" key={sale.id}>
              <header><div><span className="quick-sale-reference">#{sale.id}</span><span className={`quick-sale-status status-${sale.status.toLowerCase()}`}>{t(statusLabels[sale.status])}</span></div><time dateTime={sale.createdAt}>{new Date(sale.createdAt).toLocaleDateString('fr-FR')}</time></header>
              <div className="quick-sale-card-main"><div><strong>{sale.productTitle}</strong><span>{sale.customerName} · {sale.customerPhone}</span><small>{sale.customerCity}{sale.quantity > 1 ? ` · ${sale.quantity} ${t('unités')}` : ''}</small></div><strong>{formatAr(sale.totalAmount)}</strong></div>
              <div className="quick-sale-progress" aria-label={`${t('Statut')}: ${t(statusLabels[sale.status])}`}>
                {(['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED'] as const).map((step, index) => {
                  const currentIndex = sale.status === 'CANCELLED' ? -1 : ['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED'].indexOf(sale.status)
                  return <span key={step} className={index <= currentIndex ? 'is-complete' : ''} />
                })}
              </div>
              <footer><span>{sale.commissionCredited ? <><BadgeCheck size={15} />{t('Commission créditée')}</> : <><ShieldCheck size={15} />{t('Commission après livraison et paiement confirmés')}</>}</span><strong>{formatAr(sale.commissionAmount)}</strong>{!sale.commissionCredited && <small>{formatAr(sale.unitCommissionAmount)} × {sale.quantity} = {t('commission totale')}</small>}</footer>
            </article>
          ))}</div>}
        </>}
      </section>

      <Modal open={createOpen} title={t('Enregistrer une vente rapide')} className="quick-sale-create-modal" onClose={() => !saving && setCreateOpen(false)} footer={<><button type="button" className="outline-button" disabled={saving} onClick={() => setCreateOpen(false)}>{t('Annuler')}</button><button type="submit" form="quick-sale-create-form" className="primary-button" disabled={saving}>{saving ? t('Enregistrement…') : t('Enregistrer la commande')}</button></>}>
        <form id="quick-sale-create-form" className="quick-sale-form" onSubmit={(event) => void submit(event)}>
          <div className="quick-sale-form-intro"><span><ClipboardList size={20} /></span><p>{t('La commande sera transmise à l’administration pour contacter le client, réaliser la vente et confirmer le paiement.')}</p></div>
          {error && <p className="quick-sales-error" role="alert">{error}</p>}
          <section><h3>{t('Offre et commande')}</h3>
            {selectedProduct ? (
              <div className="quick-sale-selected-product">
                <span className="quick-sale-selected-product-check"><Check size={17} aria-hidden="true" /></span>
                <div><small>{t('Offre sélectionnée')} · {selectedProduct.reference}</small><strong>{selectedProduct.title}</strong><span>{formatAr(selectedProduct.price)}</span></div>
                <button type="button" className="outline-button compact" onClick={() => { setSelectedProduct(null); setProductPickerOpen(true) }}>{t('Changer')}</button>
              </div>
            ) : productPickerOpen && (
              <div className="quick-sale-product-picker">
                <label htmlFor="quick-sale-product-search">{t('Offre disponible')} *</label>
                <div className="quick-sale-product-search">
                  <Search size={17} aria-hidden="true" />
                  <input id="quick-sale-product-search" type="search" autoFocus autoComplete="off" maxLength={100} aria-required="true" aria-describedby="quick-sale-product-search-hint" value={productSearch} placeholder={t('Nom du produit ou référence PRD-000001')} onChange={(event) => setProductSearch(event.target.value)} />
                  {productSearch && <button type="button" aria-label={t('Effacer la recherche')} onClick={() => setProductSearch('')}><X size={16} /></button>}
                </div>
                <small className="quick-sale-product-search-hint" id="quick-sale-product-search-hint">{t('Recherchez par nom ou référence. Les résultats sont chargés par pages.')}</small>
                {productSearch.trim() && Array.from(productSearch.trim()).length < 3
                  ? <p className="quick-sale-product-picker-message">{t('Saisissez au moins 3 caractères pour rechercher.')}</p>
                  : loadingProducts
                    ? <p className="quick-sale-product-picker-message" role="status">{t('Recherche des offres…')}</p>
                    : productResults.length
                      ? <>
                          {productError && <p className="quick-sales-error" role="alert">{productError}</p>}
                          <div className="quick-sale-product-results" role="listbox" aria-label={t(productSearch.trim() ? 'Résultats de recherche' : 'Offres récentes')}>
                            {productResults.map((product) => <button type="button" role="option" aria-selected={false} key={product.id} onClick={() => chooseProduct(product)}>
                              <span><strong>{product.title}</strong><small>{product.reference} · {formatAr(product.price)}</small></span>
                              <span className="quick-sale-product-commission"><small>{t('Commission par pièce')}</small>{formatAr(product.fullCycleCommissionAmount)}</span>
                            </button>)}
                          </div>
                          {hasMoreProducts && <button type="button" className="outline-button compact quick-sale-load-more" disabled={loadingMoreProducts} onClick={() => void loadMoreProducts()}>{loadingMoreProducts ? t('Chargement…') : t('Charger plus de résultats')}</button>}
                        </>
                      : productError
                        ? <p className="quick-sales-error" role="alert">{productError}</p>
                        : <p className="quick-sale-product-picker-message" role="status">{t(productSearch ? 'Aucune offre trouvée. Essayez une autre recherche.' : 'Aucune offre rapide publiée disponible.')}</p>}
              </div>
            )}
            {selectedProduct && <div className="quick-sale-price-note"><span>{t('Commission par pièce')}</span><strong>{formatAr(selectedProduct.fullCycleCommissionAmount)}</strong><small>{estimatedCommission === null ? t('Saisissez une quantité valide.') : `${form.quantity} × ${formatAr(selectedProduct.fullCycleCommissionAmount)} = ${formatAr(estimatedCommission.toString())} · ${t('Commission totale estimée')}`}</small><small>{t('Le montant unitaire est figé à la création et crédité après validation admin.')}</small></div>}
            <label>{t('Quantité')} *<input required type="number" min={selectedProduct?.quickSaleMinQuantity ?? 1} max="99" step="1" value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} />{selectedProduct && <small className="quick-sale-quantity-hint">{t('Minimum requis')}: {selectedProduct.quickSaleMinQuantity}</small>}</label>
          </section>
          <section><h3>{t('Coordonnées du client')}</h3>
            <label>{t('Nom du client')} *<input required minLength={2} maxLength={150} autoComplete="name" value={form.customerName} onChange={(event) => setForm((current) => ({ ...current, customerName: event.target.value }))} /></label>
            <div className="quick-sale-form-row"><label>{t('Téléphone')} *<input required minLength={7} maxLength={30} type="tel" autoComplete="tel" value={form.customerPhone} onChange={(event) => setForm((current) => ({ ...current, customerPhone: event.target.value }))} /></label><label>{t('Email')}<input type="email" maxLength={255} autoComplete="email" value={form.customerEmail} onChange={(event) => setForm((current) => ({ ...current, customerEmail: event.target.value }))} /></label></div>
            <div className="quick-sale-form-row"><label>{t('Ville')} *<input required minLength={2} maxLength={100} autoComplete="address-level2" value={form.customerCity} onChange={(event) => setForm((current) => ({ ...current, customerCity: event.target.value }))} /></label><label>{t('Adresse de livraison ou d’intervention')}<input maxLength={1000} autoComplete="street-address" value={form.deliveryAddress} onChange={(event) => setForm((current) => ({ ...current, deliveryAddress: event.target.value }))} /></label></div>
            <label>{t('Note pour l’administration')}<textarea maxLength={1000} value={form.agentNote} onChange={(event) => setForm((current) => ({ ...current, agentNote: event.target.value }))} placeholder={t('Détails utiles pour joindre le client ou préparer la commande')} /></label>
          </section>
        </form>
      </Modal>
    </div>
  )
}
