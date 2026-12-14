import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Archive, ImagePlus, Package, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import api, {
  type MarketplaceOrder,
  type MarketplaceOrderStatus,
  type MarketplaceProduct,
  type MarketplaceProductInput,
} from '../../api/client'
import { CatalogSelect } from '../ui/CatalogSelect'
import { useI18n } from '../../i18n'
import { CATEGORY_OPTIONS, getCatalogSelectOptions } from '../../constants/catalog-options'
import { confirmAction } from '../../utils/confirmation'
import { notify } from '../../utils/toast'

type VariantDraft = { id?: number; label: string; stock: string }
type SellerProductDraft = {
  title: string
  category: string
  description: string
  price: string
  status: 'PUBLIE' | 'ARCHIVE'
  variants: VariantDraft[]
}

const blankDraft: SellerProductDraft = {
  title: '',
  category: '',
  description: '',
  price: '',
  status: 'PUBLIE',
  variants: [{ label: 'Taille unique', stock: '1' }],
}

const nextSellerStatuses: Record<MarketplaceOrderStatus, MarketplaceOrderStatus[]> = {
  DEMANDEE: ['CONFIRMEE', 'ANNULEE'],
  CONFIRMEE: ['EN_PREPARATION', 'ANNULEE'],
  EN_PREPARATION: ['PRETE', 'ANNULEE'],
  PRETE: ['EXPEDIEE', 'LIVREE', 'ANNULEE'],
  EXPEDIEE: ['LIVREE'],
  LIVREE: [],
  ANNULEE: [],
}

const statusLabels: Record<MarketplaceOrderStatus, string> = {
  DEMANDEE: 'Demandée',
  CONFIRMEE: 'Confirmée',
  EN_PREPARATION: 'En préparation',
  PRETE: 'Prête',
  EXPEDIEE: 'Expédiée',
  LIVREE: 'Livrée',
  ANNULEE: 'Annulée',
}

function formatAr(amount: string) {
  return `${BigInt(amount).toLocaleString('fr-FR')} Ar`
}

function toInput(product: MarketplaceProduct): SellerProductDraft {
  return {
    title: product.title,
    category: product.category,
    description: product.description,
    price: product.price,
    status: product.status === 'ARCHIVE' ? 'ARCHIVE' : 'PUBLIE',
    variants: product.variants.filter((variant) => variant.isActive !== false).map((variant) => ({
      id: variant.id,
      label: variant.label,
      stock: String(variant.stock),
    })),
  }
}

export function MarketplaceSellerPanel({ eligible, onProductDeleted }: { eligible: boolean; onProductDeleted: (productId: number) => void }) {
  const { t } = useI18n()
  const [products, setProducts] = useState<MarketplaceProduct[]>([])
  const [orders, setOrders] = useState<MarketplaceOrder[]>([])
  const [draft, setDraft] = useState<SellerProductDraft>(blankDraft)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [imageFile, setImageFile] = useState<File>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null)
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const imageInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    Promise.all([api.marketplaceSellerProducts(), api.marketplaceSellerOrders()])
      .then(([loadedProducts, loadedOrders]) => {
        if (!active) return
        setProducts(loadedProducts)
        setOrders(loadedOrders)
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : t('Impossible de charger votre espace vendeur.'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [t])

  function resetForm() {
    setDraft(blankDraft)
    setEditingId(null)
    setImageFile(undefined)
    if (imageInput.current) imageInput.current.value = ''
  }

  function editProduct(product: MarketplaceProduct) {
    setDraft(toInput(product))
    setEditingId(product.id)
    setImageFile(undefined)
    if (imageInput.current) imageInput.current.value = ''
  }

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) => variantIndex === index
        ? { ...variant, ...patch }
        : variant),
    }))
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input: MarketplaceProductInput = {
      title: draft.title.trim(),
      category: draft.category.trim(),
      description: draft.description.trim(),
      price: Number(draft.price),
      status: draft.status,
      variants: draft.variants.map((variant) => ({
        ...(variant.id === undefined ? {} : { id: variant.id }),
        label: variant.label.trim(),
        stock: Number(variant.stock),
      })),
    }
    if (!Number.isSafeInteger(input.price) || input.price < 1
      || input.variants.length === 0
      || input.variants.some((variant) => !variant.label || !Number.isInteger(variant.stock) || variant.stock < 0)) {
      setError(t('Vérifiez le prix, le stock et les déclinaisons.'))
      return
    }

    setSaving(true)
    setError('')
    try {
      const saved = await api.saveMarketplaceSellerProduct(input, imageFile, editingId ?? undefined)
      setProducts((current) => editingId
        ? current.map((product) => product.id === saved.id ? saved : product)
        : [saved, ...current])
      resetForm()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('Impossible d’enregistrer votre article.'))
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct(product: MarketplaceProduct) {
    if (deletingProductId !== null) return
    const confirmed = await confirmAction({
      title: t('Supprimer cet article ?'),
      message: t('L’article sera retiré de votre boutique. Les commandes déjà passées resteront dans l’historique.'),
      confirmLabel: t('Supprimer'),
      destructive: true,
    })
    if (!confirmed) return
    setDeletingProductId(product.id)
    setError('')
    try {
      await api.deleteMarketplaceSellerProduct(product.id)
      setProducts((current) => current.filter((item) => item.id !== product.id))
      onProductDeleted(product.id)
      if (editingId === product.id) resetForm()
      notify(t('Article supprimé.'), 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : t('Impossible de supprimer votre article.')
      setError(message)
      notify(message, 'error')
    } finally {
      setDeletingProductId(null)
    }
  }

  async function updateOrder(order: MarketplaceOrder, status: MarketplaceOrderStatus) {
    setBusyOrderId(order.id)
    setError('')
    try {
      const updated = await api.updateMarketplaceSellerOrder(order.id, status)
      setOrders((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('Impossible de mettre à jour cette vente.'))
    } finally {
      setBusyOrderId(null)
    }
  }

  return (
    <div className="marketplace-seller-panel">
      {!eligible && <div className="marketplace-seller-notice" role="status">
        {t('Votre badge abonné n’est pas actif. Vous pouvez terminer vos commandes existantes, mais vos articles ne sont pas visibles et vous ne pouvez pas publier ou remettre en vente.')}
      </div>}
      {error && <div className="marketplace-alert" role="alert">{error}</div>}
      {loading ? <div className="marketplace-empty">{t('Chargement de votre espace vendeur...')}</div> : (
        <div className="marketplace-seller-layout">
          <section className="marketplace-seller-products">
            <header className="marketplace-seller-heading">
              <div><p className="eyebrow">{t('VOTRE BOUTIQUE')}</p><h2>{t('Mes articles')} <span>{products.length}</span></h2></div>
              {editingId !== null && <button type="button" className="marketplace-refresh" onClick={resetForm}><X size={15} /> {t('Annuler')}</button>}
            </header>
            <form className="marketplace-seller-form" onSubmit={(event) => void saveProduct(event)}>
              <h3>{editingId === null ? t('Publier un article') : t('Modifier un article')}</h3>
              <div className="marketplace-seller-fields">
                <label className="marketplace-field"><span>{t('Nom du produit')}</span><input required minLength={2} maxLength={200} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></label>
                <label className="marketplace-field"><span>{t('Catégorie')}</span><CatalogSelect options={getCatalogSelectOptions(CATEGORY_OPTIONS, draft.category)} value={draft.category} onChange={(category) => setDraft((current) => ({ ...current, category }))} placeholder={t('Choisir ou rechercher une catégorie')} /></label>
                <label className="marketplace-field"><span>{t('Prix (Ar)')}</span><input required type="number" min={1} step={1} value={draft.price} onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))} /></label>
                <label className="marketplace-field"><span>{t('Photo (JPEG, PNG ou WebP, max. 5 Mo)')}</span><input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0])} /></label>
              </div>
              <label className="marketplace-field"><span>{t('Description')}</span><textarea required minLength={10} maxLength={5000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></label>
              <div className="marketplace-seller-variants">
                <strong>{t('Options et stocks')}</strong>
                {draft.variants.map((variant, index) => (
                  <div className="marketplace-seller-variant" key={variant.id ?? `new-${index}`}>
                    <label className="marketplace-field"><span>{t('Option')}</span><input required maxLength={100} value={variant.label} onChange={(event) => updateVariant(index, { label: event.target.value })} /></label>
                    <label className="marketplace-field"><span>{t('Stock')}</span><input required type="number" min={0} max={100000} step={1} value={variant.stock} onChange={(event) => updateVariant(index, { stock: event.target.value })} /></label>
                    <button type="button" className="marketplace-icon-button" aria-label={t('Retirer cette option')} disabled={draft.variants.length === 1} onClick={() => setDraft((current) => ({ ...current, variants: current.variants.filter((_, variantIndex) => variantIndex !== index) }))}><X size={16} /></button>
                  </div>
                ))}
                <button type="button" className="marketplace-refresh" onClick={() => setDraft((current) => ({ ...current, variants: [...current.variants, { label: '', stock: '0' }] }))}><Plus size={15} /> {t('Ajouter une option')}</button>
              </div>
              {editingId !== null && <label className="marketplace-field"><span>{t('Visibilité')}</span><select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as SellerProductDraft['status'] }))}>
                <option value="PUBLIE" disabled={!eligible}>{t('Publié')}</option>
                <option value="ARCHIVE">{t('Archivé')}</option>
              </select></label>}
              <button type="submit" className="primary-button" disabled={saving || (!eligible && (editingId === null || draft.status === 'PUBLIE'))}>
                {saving ? t('Enregistrement...') : editingId === null ? <><ImagePlus size={16} /> {t('Publier immédiatement')}</> : <><Save size={16} /> {t('Enregistrer les modifications')}</>}
              </button>
            </form>

            <div className="marketplace-seller-product-list">
              {products.map((product) => (
                <article className="marketplace-seller-product" key={product.id}>
                  <div><strong>{product.title}</strong><span>{formatAr(product.price)} · {product.variants.reduce((total, variant) => total + (variant.isActive === false ? 0 : variant.stock), 0)} {t('en stock')}</span></div>
                  <span className={`marketplace-status status-${product.status.toLowerCase()}`}>{t(product.status === 'PUBLIE' ? 'Publié' : product.status === 'ARCHIVE' ? 'Archivé' : 'Brouillon')}</span>
                  <div className="marketplace-seller-actions">
                    <button type="button" className="marketplace-icon-button" aria-label={`${t('Modifier')} ${product.title}`} disabled={deletingProductId !== null} onClick={() => editProduct(product)}><Pencil size={15} /></button>
                    {product.status === 'PUBLIE' && <button type="button" className="marketplace-icon-button" aria-label={`${t('Archiver')} ${product.title}`} disabled={deletingProductId !== null} onClick={() => {
                      setDraft({ ...toInput(product), status: 'ARCHIVE' })
                      setEditingId(product.id)
                      setImageFile(undefined)
                      if (imageInput.current) imageInput.current.value = ''
                    }}><Archive size={15} /></button>}
                    <button type="button" className="marketplace-icon-button marketplace-delete-product" aria-label={`${t('Supprimer')} ${product.title}`} title={t('Supprimer')} disabled={deletingProductId !== null || saving} onClick={() => void deleteProduct(product)}><Trash2 size={15} /></button>
                  </div>
                </article>
              ))}
              {!products.length && <div className="marketplace-empty"><Package size={25} /><p>{t('Vous n’avez pas encore publié d’article.')}</p></div>}
            </div>
          </section>

          <section className="marketplace-seller-orders">
            <header className="marketplace-seller-heading"><div><p className="eyebrow">{t('COMMANDES REÇUES')}</p><h2>{t('Mes ventes')} <span>{orders.length}</span></h2></div></header>
            {orders.length ? orders.map((order) => {
              const buyerName = [order.agent?.agentProfile?.firstName, order.agent?.agentProfile?.lastName].filter(Boolean).join(' ') || order.agent?.email || t('Agent acheteur')
              const nextStatuses = nextSellerStatuses[order.status]
              return <article className="marketplace-order-card marketplace-seller-order-card" key={order.id}>
                <header><div><span className="marketplace-order-number">#{order.id}</span><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString('fr-FR')}</time></div><span className={`marketplace-status status-${order.status.toLowerCase()}`}>{t(statusLabels[order.status])}</span></header>
                <p className="marketplace-seller-buyer"><strong>{buyerName}</strong>{order.agent?.agentProfile?.phone && <a href={`tel:${order.agent.agentProfile.phone}`}>{order.agent.agentProfile.phone}</a>}</p>
                <div className="marketplace-order-items">{order.items.map((item) => <div key={item.id}><strong>{item.productName}</strong><span>{item.variantLabel} · {item.quantity} × {formatAr(item.unitPrice)}</span></div>)}</div>
                <div className="marketplace-order-totals"><strong>{t('Sous-total des articles')}</strong><strong>{formatAr(order.itemsAmount)}</strong></div>
                <p className="marketplace-payment-status">{t('Paiement et frais de remise à convenir directement avec l’acheteur.')}</p>
                {order.deliveryAddress && <p className="marketplace-order-address">{t('Adresse ou point de remise')}: {order.deliveryAddress}</p>}
                {order.agentNote && <p className="marketplace-order-address">{t('Note de l’acheteur')}: {order.agentNote}</p>}
                {nextStatuses.length > 0 && <div className="marketplace-seller-order-actions">{nextStatuses.map((status) => <button key={status} type="button" className={status === 'ANNULEE' ? 'outline-button' : 'primary-button'} disabled={busyOrderId === order.id} onClick={() => void updateOrder(order, status)}>{busyOrderId === order.id ? t('Mise à jour...') : status === 'ANNULEE' ? t('Refuser / annuler') : t(statusLabels[status])}</button>)}</div>}
              </article>
            }) : <div className="marketplace-empty"><Package size={25} /><p>{t('Aucune commande reçue pour le moment.')}</p></div>}
          </section>
        </div>
      )}
    </div>
  )
}
