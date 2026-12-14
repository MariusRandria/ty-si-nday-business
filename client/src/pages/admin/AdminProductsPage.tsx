import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import api, { type AdminProduct, type CreateProductInput } from '../../api/client'
import { notify } from '../../utils/toast'
import { confirmAction } from '../../utils/confirmation'
import { LoadingState } from '../../components/ui/LoadingState'
import { Modal } from '../../components/ui/Modal'
import { CatalogSelect } from '../../components/ui/CatalogSelect'
import { FileText, ImagePlus, Package, Pencil, Plus, Trash2, Video, X } from 'lucide-react'
import { CATEGORY_OPTIONS, getCatalogSelectOptions, SECTOR_OPTIONS } from '../../constants/catalog-options'

const MAX_MEDIA_FILES = 6
const MAX_MEDIA_FILE_SIZE = 20 * 1024 * 1024

const initialForm: {
  type: 'SERVICE' | 'PRODUCT'
  salesProcess: 'ACCOMPANIED' | 'QUICK' | 'BOTH'
  quickSaleMinQuantity: string
  title: string
  description: string
  targetAudience: string
  salesPitch: string
  price: string
  priceMode: 'FIXED' | 'QUOTE'
  domain: string
  sector: string
  category: string
  leadCommissionAmount: string
  saleCommissionAmount: string
  fullCycleCommissionAmount: string
  status: 'BROUILLON' | 'PUBLIE'
} = {
  type: 'SERVICE',
  salesProcess: 'ACCOMPANIED',
  quickSaleMinQuantity: '1',
  title: '',
  description: '',
  targetAudience: '',
  salesPitch: '',
  price: '',
  priceMode: 'FIXED',
  domain: '',
  sector: '',
  category: '',
  leadCommissionAmount: '',
  saleCommissionAmount: '',
  fullCycleCommissionAmount: '',
  status: 'BROUILLON',
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [form, setForm] = useState(initialForm)
  const [mediaFiles, setMediaFiles] = useState<Array<{ file: File; url: string }>>([])
  const mediaFilesRef = useRef(mediaFiles)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null)
  const [busyProductId, setBusyProductId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('TOUS')
  const [query, setQuery] = useState('')

  useEffect(() => () => mediaFilesRef.current.forEach(({ url }) => URL.revokeObjectURL(url)), [])

  async function loadProducts() {
    try { setProducts(await api.adminProducts()); setError('') }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de charger le catalogue.') }
    finally { setLoading(false) }
  }
  useEffect(() => { loadProducts() }, [])

  function openCreateModal() {
    setEditingProduct(null)
    setForm({ ...initialForm })
    clearMediaFiles()
    setError('')
    setCreateOpen(true)
  }

  function openEditModal(product: AdminProduct) {
    setEditingProduct(product)
    setForm({
      type: product.type,
      salesProcess: product.salesProcess,
      quickSaleMinQuantity: String(product.quickSaleMinQuantity),
      title: product.title,
      description: product.description,
      targetAudience: product.targetAudience,
      salesPitch: product.salesPitch,
      price: product.price ?? '',
      priceMode: product.priceMode,
      domain: product.domain ?? '',
      sector: product.sector ?? '',
      category: product.category ?? '',
      leadCommissionAmount: product.leadCommissionAmount ?? '',
      saleCommissionAmount: product.saleCommissionAmount ?? '',
      fullCycleCommissionAmount: product.fullCycleCommissionAmount ?? '',
      status: product.status === 'PUBLIE' ? 'PUBLIE' : 'BROUILLON',
    })
    clearMediaFiles()
    setError('')
    setCreateOpen(true)
  }

  function clearMediaFiles() {
    mediaFiles.forEach(({ url }) => URL.revokeObjectURL(url))
    mediaFilesRef.current = []
    setMediaFiles([])
  }

  function closeCreateModal() {
    if (!saving) {
      setCreateOpen(false)
      setEditingProduct(null)
      clearMediaFiles()
    }
  }

  const existingMediaCount = editingProduct?.files?.length ?? 0

  function addMediaFiles(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (existingMediaCount + mediaFilesRef.current.length + incoming.length > MAX_MEDIA_FILES) {
      setError(`Ajoutez au maximum ${MAX_MEDIA_FILES} fichiers média.`)
      return
    }
    const oversizedFile = incoming.find((file) => file.size > MAX_MEDIA_FILE_SIZE)
    if (oversizedFile) {
      setError(`${oversizedFile.name} dépasse la taille maximale de 20 Mo.`)
      return
    }
    setError('')
    const next = [...mediaFilesRef.current, ...incoming.map((file) => ({ file, url: URL.createObjectURL(file) }))]
    mediaFilesRef.current = next
    setMediaFiles(next)
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const input: CreateProductInput = {
        ...form,
        price: form.priceMode === 'FIXED' ? Number(form.price) : null,
        leadCommissionAmount: form.salesProcess === 'QUICK' ? null : Number(form.leadCommissionAmount),
        saleCommissionAmount: form.salesProcess === 'QUICK' ? null : Number(form.saleCommissionAmount),
        fullCycleCommissionAmount: Number(form.fullCycleCommissionAmount),
        quickSaleMinQuantity: Number(form.quickSaleMinQuantity),
      }
      const newMedia = mediaFiles.map(({ file }) => file)
      if (editingProduct) {
        const { status: _status, ...updateInput } = input
        await api.updateProduct(editingProduct.id, updateInput, newMedia)
      } else {
        await api.createProduct(input, newMedia)
      }
      setForm(initialForm)
      clearMediaFiles()
      setCreateOpen(false)
      setEditingProduct(null)
      await loadProducts()
      notify(editingProduct ? 'Offre modifiée.' : form.status === 'PUBLIE' ? 'Produit publié et agents notifiés.' : 'Brouillon enregistré.', 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : editingProduct ? 'Impossible de modifier l’offre.' : 'Impossible de créer le produit.'
      setError(message)
      notify(message, 'error')
    } finally { setSaving(false) }
  }

  async function changeStatus(product: AdminProduct, status: 'BROUILLON' | 'PUBLIE' | 'ARCHIVE') {
    if (status === 'ARCHIVE' || status === 'PUBLIE') {
      const confirmed = await confirmAction({
        title: status === 'ARCHIVE' ? 'Archiver ce produit ?' : 'Publier ce produit ?',
        message: status === 'ARCHIVE'
          ? `${product.title} ne sera plus proposé aux agents. Les rapports existants restent conservés.`
          : `${product.title} sera visible par les agents${product.status !== 'PUBLIE' ? ', qui seront notifiés' : ''}.`,
        confirmLabel: status === 'ARCHIVE' ? 'Archiver' : 'Publier',
        destructive: status === 'ARCHIVE',
      })
      if (!confirmed) return
    }
    setBusyProductId(product.id)
    try {
      const updated = await api.updateProductStatus(product.id, status)
      setProducts((current) => current.map((item) => item.id === updated.id ? updated : item))
      notify(status === 'PUBLIE' ? 'Produit publié. Les agents actifs ont été notifiés.' : 'Statut du produit mis à jour.', 'success')
    } catch (caught) { notify(caught instanceof Error ? caught.message : 'Impossible de modifier le produit.', 'error') }
    finally { setBusyProductId(null) }
  }

  async function deleteProduct(product: AdminProduct) {
    if (busyProductId !== null) return
    const confirmed = await confirmAction({
      title: 'Supprimer cette offre ?',
      message: 'Cette offre sera supprimée si aucun rapport ne lui est lié. Les offres liées à des rapports doivent être archivées afin de préserver leur historique.',
      confirmLabel: 'Supprimer',
      destructive: true,
    })
    if (!confirmed) return
    setBusyProductId(product.id)
    try {
      await api.deleteAdminProduct(product.id)
      setProducts((current) => current.filter((item) => item.id !== product.id))
      notify('Offre supprimée.', 'success')
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : 'Impossible de supprimer cette offre.', 'error')
    } finally { setBusyProductId(null) }
  }

  const counts = {
    PUBLIE: products.filter((product) => product.status === 'PUBLIE').length,
    BROUILLON: products.filter((product) => product.status === 'BROUILLON').length,
    ARCHIVE: products.filter((product) => product.status === 'ARCHIVE').length,
  }
  const visibleProducts = products.filter((product) => (filter === 'TOUS' || product.status === filter) && product.title.toLowerCase().includes(query.toLowerCase()))

  return <div className="admin-products-page">
    <section className="page-heading admin-catalog-heading"><div><p className="eyebrow">OFFRES DU CATALOGUE</p><h1>Catalogue produits</h1><p className="intro">Créez les offres que les agents présenteront à leurs clients, puis publiez-les quand elles sont prêtes.</p></div><div className="admin-catalog-heading-actions"><span className="catalog-total">{products.length} produit{products.length === 1 ? '' : 's'}</span><button type="button" className="primary-button admin-catalog-create-button" onClick={openCreateModal}><Plus size={17} aria-hidden="true" />Nouvelle offre</button></div></section>
    <section className="admin-catalog-stats" aria-label="Résumé du catalogue"><article><span>Publiés</span><strong>{counts.PUBLIE}</strong></article><article><span>Brouillons</span><strong>{counts.BROUILLON}</strong></article><article><span>Archivés</span><strong>{counts.ARCHIVE}</strong></article></section>
    <section className="panel admin-table-panel admin-catalog-list"><div className="panel-heading"><div><span className="section-kicker">CATALOGUE</span><h2>Produits</h2></div><button className="outline-button" onClick={() => { setLoading(true); loadProducts() }}>Actualiser</button></div>
      <div className="filter-row admin-catalog-filters">{['TOUS', 'PUBLIE', 'BROUILLON', 'ARCHIVE'].map((status) => <button key={status} type="button" className={`filter ${filter === status ? 'active' : ''}`} onClick={() => setFilter(status)}>{status === 'TOUS' ? 'Tous' : status.toLowerCase()} <b>{status === 'TOUS' ? products.length : counts[status as keyof typeof counts]}</b></button>)}<input className="catalog-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un produit" /></div>
      {loading ? <LoadingState label="Chargement du catalogue…" variant="table" /> : products.length === 0 ? <div className="empty-state">Aucune offre pour le moment. Utilisez « Nouvelle offre » pour ajouter la première.</div> : visibleProducts.length === 0 ? <div className="empty-state">Aucun produit ne correspond à ces filtres.</div> : <table><thead><tr><th>PRODUIT</th><th>PRIX ET COMMISSIONS</th><th>PUBLIC CIBLE</th><th>STATUT</th><th>ACTION</th></tr></thead><tbody>{visibleProducts.map((product) => <tr key={product.id}><td><strong>{product.title}</strong><small className="table-subtext">Réf. {product.reference}</small><small className="table-subtext">{product.description}</small>{(product.salesProcess === 'QUICK' || product.salesProcess === 'BOTH') && <small className="table-subtext">Minimum vente rapide : {product.quickSaleMinQuantity} unité(s)</small>}</td><td><strong>{product.priceMode === 'FIXED' && product.price !== null ? `${Number(product.price).toLocaleString('fr-FR')} Ar` : 'Sur devis'}</strong><small className="table-subtext">Lead {product.leadCommissionAmount ? Number(product.leadCommissionAmount).toLocaleString('fr-FR') : '—'} · Vente {product.saleCommissionAmount ? Number(product.saleCommissionAmount).toLocaleString('fr-FR') : '—'} · Cycle complet {product.fullCycleCommissionAmount ? Number(product.fullCycleCommissionAmount).toLocaleString('fr-FR') : '—'} Ar</small></td><td>{product.targetAudience}</td><td><span className={`status ${product.status.toLowerCase()}`}>{product.status.toLowerCase()}</span></td><td><div className="action-group">{product.status !== 'PUBLIE' && <button className="approve-button" disabled={busyProductId !== null} onClick={() => void changeStatus(product, 'PUBLIE')}>{busyProductId === product.id ? 'Publication…' : 'Publier'}</button>}{product.status === 'PUBLIE' && <button className="reject-button" disabled={busyProductId !== null} onClick={() => void changeStatus(product, 'ARCHIVE')}>{busyProductId === product.id ? 'Archivage…' : 'Archiver'}</button>}{product.status === 'ARCHIVE' && <button className="outline-button compact" disabled={busyProductId !== null} onClick={() => void changeStatus(product, 'BROUILLON')}>{busyProductId === product.id ? 'Réactivation…' : 'Réactiver en brouillon'}</button>}<button type="button" className="outline-button compact" disabled={busyProductId !== null} onClick={() => openEditModal(product)}><Pencil size={14} aria-hidden="true" /> Modifier</button><button type="button" className="outline-button compact admin-product-delete" disabled={busyProductId !== null} onClick={() => void deleteProduct(product)}><Trash2 size={14} /> Supprimer</button></div></td></tr>)}</tbody></table>}
    </section>
    <Modal
      open={createOpen}
      title={editingProduct ? 'Modifier une offre du catalogue' : 'Créer une offre au catalogue'}
      onClose={closeCreateModal}
      className="admin-product-create-modal"
      footer={<div className="admin-product-modal-actions">
        <p>Les champs marqués <strong>*</strong> sont obligatoires.</p>
        <div><button type="button" className="outline-button" disabled={saving} onClick={closeCreateModal}>Annuler</button><button type="submit" form="admin-product-create-form" className="primary-button" disabled={saving}>{saving ? 'Enregistrement…' : editingProduct ? 'Enregistrer les modifications' : form.status === 'PUBLIE' ? 'Publier l’offre' : 'Enregistrer le brouillon'}</button></div>
      </div>}
    >
      <form id="admin-product-create-form" className="admin-product-form" onSubmit={saveProduct}>
        <div className="admin-product-modal-intro"><span><Package size={20} aria-hidden="true" /></span><div><p className="eyebrow">{editingProduct ? 'MODIFIER L’OFFRE' : 'NOUVELLE OFFRE'}</p><p>Renseignez l’offre et les commissions qui seront versées aux agents.</p></div></div>
        {error && <div className="admin-product-modal-error" role="alert">{error}</div>}
        <section className="admin-product-form-section">
          <header><span>01</span><div><h3>Informations de l’offre</h3><p>Indiquez les informations nécessaires pour la présenter aux agents.</p></div></header>
          <div className="admin-product-fields">
            <label>Type d’offre *<select required value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value === 'PRODUCT' ? 'PRODUCT' : 'SERVICE' }))}><option value="SERVICE">Service</option><option value="PRODUCT">Produit</option></select></label>
            <label>Parcours de vente *<select required value={form.salesProcess} onChange={(event) => setForm((current) => {
              const salesProcess = event.target.value as typeof current.salesProcess
              return { ...current, salesProcess, ...(salesProcess === 'ACCOMPANIED' ? {} : { priceMode: 'FIXED' as const }) }
            })}><option value="ACCOMPANIED">Accompagnée — prospects et rapports</option><option value="QUICK">Rapide — commande gérée par l’administration</option><option value="BOTH">Les deux parcours</option></select></label>
            {(form.salesProcess === 'QUICK' || form.salesProcess === 'BOTH') && <label>Quantité minimale en vente rapide *<input required type="number" min="1" max="99" step="1" value={form.quickSaleMinQuantity} onChange={(event) => setForm((current) => ({ ...current, quickSaleMinQuantity: event.target.value }))} /><small>La quantité saisie par l’agent ne pourra pas être inférieure à ce minimum.</small></label>}
            <label className="field-full">Nom du produit ou service *<input required minLength={2} maxLength={200} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Ex. Digitalisation d’entreprise" /></label>
            <label>Domaine *<input required minLength={2} maxLength={100} value={form.domain} onChange={(event) => setForm((current) => ({ ...current, domain: event.target.value }))} placeholder="Ex. Technologies" /></label>
            <label>Secteur *<CatalogSelect options={getCatalogSelectOptions(SECTOR_OPTIONS, form.sector)} value={form.sector} onChange={(sector) => setForm((current) => ({ ...current, sector }))} placeholder="Choisir ou rechercher un secteur" /></label>
            <label>Catégorie *<CatalogSelect options={getCatalogSelectOptions(CATEGORY_OPTIONS, form.category)} value={form.category} onChange={(category) => setForm((current) => ({ ...current, category }))} placeholder="Choisir ou rechercher une catégorie" /></label>
            <label>Public cible *<input required value={form.targetAudience} onChange={(event) => setForm((current) => ({ ...current, targetAudience: event.target.value }))} placeholder="Ex. PME, grandes entreprises…" /></label>
            <label className="field-full">Description *<textarea required minLength={10} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Présentez l’offre, ses bénéfices et les besoins auxquels elle répond." /></label>
            <label className="field-full">Argumentaire commercial *<textarea required minLength={5} value={form.salesPitch} onChange={(event) => setForm((current) => ({ ...current, salesPitch: event.target.value }))} placeholder="Les points clés à présenter lors d’un échange avec un prospect." /></label>
          </div>
        </section>
        <section className="admin-product-form-section">
          <header><span>02</span><div><h3>Prix et rémunération</h3><p>Définissez le tarif client et les commissions fixes associées à cette offre.</p></div></header>
          <fieldset className="admin-product-price-mode"><legend>Tarification client *</legend><div className="admin-product-price-options">
            <label className={form.priceMode === 'FIXED' ? 'is-selected' : ''}><input type="radio" name="product-price-mode" checked={form.priceMode === 'FIXED'} onChange={() => setForm((current) => ({ ...current, priceMode: 'FIXED' }))} /><span><strong>Prix fixe</strong><small>Le tarif est connu à l’avance.</small></span></label>
            <label className={form.priceMode === 'QUOTE' ? 'is-selected' : ''}><input type="radio" name="product-price-mode" disabled={form.salesProcess !== 'ACCOMPANIED'} checked={form.priceMode === 'QUOTE'} onChange={() => setForm((current) => ({ ...current, priceMode: 'QUOTE', price: '' }))} /><span><strong>Sur devis</strong><small>{form.salesProcess === 'ACCOMPANIED' ? 'Le tarif dépend du besoin client.' : 'Disponible uniquement pour le parcours accompagné.'}</small></span></label>
          </div></fieldset>
          {form.priceMode === 'FIXED' && <label className="admin-product-fixed-price">Prix de vente *<span className="admin-product-input-unit"><input required type="number" min="1" step="1" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} placeholder="Ex. 150000" /><b>Ar</b></span></label>}
          <div className="admin-product-commission-heading"><div><h4>{form.salesProcess === 'QUICK' ? 'Commission de vente rapide' : 'Commissions par type de collaboration'}</h4><p>{form.salesProcess === 'QUICK' || form.salesProcess === 'BOTH' ? 'En vente rapide, la commission « Prospection + vente » s’applique par pièce et est multipliée par la quantité.' : 'Montants versés à l’agent selon le travail réalisé.'}</p></div><span>RÉMUNÉRATION FIXE · AR</span></div>
          <div className={`admin-product-commissions${form.salesProcess === 'QUICK' ? ' is-quick-only' : ''}`}>
            {form.salesProcess !== 'QUICK' && <>
              <label><span><span><strong>Lead</strong><small>Fournisseur du prospect</small></span></span><span className="admin-product-input-unit"><input required aria-label="Commission Lead pour le fournisseur en ariary" type="number" min="1" step="1" value={form.leadCommissionAmount} onChange={(event) => setForm((current) => ({ ...current, leadCommissionAmount: event.target.value }))} placeholder="50 000" /><b>Ar</b></span></label>
              <label><span><span><strong>Vente</strong><small>Agent closeur</small></span></span><span className="admin-product-input-unit"><input required aria-label="Commission Vente pour le closeur en ariary" type="number" min="1" step="1" value={form.saleCommissionAmount} onChange={(event) => setForm((current) => ({ ...current, saleCommissionAmount: event.target.value }))} placeholder="100 000" /><b>Ar</b></span></label>
            </>}
            <label><span><span><strong>Prospection + vente</strong><small>Agent réalisant tout le cycle</small></span></span><span className="admin-product-input-unit"><input required aria-label="Commission Prospection et vente en ariary" type="number" min="1" step="1" value={form.fullCycleCommissionAmount} onChange={(event) => setForm((current) => ({ ...current, fullCycleCommissionAmount: event.target.value }))} placeholder="150 000" /><b>Ar</b></span></label>
          </div>
        </section>
        <section className="admin-product-form-section admin-product-media-section">
          <header><span>03</span><div><h3>Supports de présentation</h3><p>Ajoutez des visuels et documents que les agents pourront montrer aux clients.</p></div></header>
          <label className="admin-product-media-picker">
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
              disabled={saving || existingMediaCount + mediaFiles.length >= MAX_MEDIA_FILES}
              onChange={addMediaFiles}
            />
            <span className="admin-product-media-picker-icon"><ImagePlus size={21} aria-hidden="true" /></span>
            <span><strong>Ajouter des fichiers</strong><small>Photos, vidéos de démonstration ou présentation PDF</small></span>
            <span className="admin-product-media-picker-action">Parcourir</span>
          </label>
          {existingMediaCount > 0 && <p className="admin-product-existing-media">{existingMediaCount} fichier{existingMediaCount === 1 ? '' : 's'} déjà associé{existingMediaCount === 1 ? '' : 's'} à l’offre seront conservé{existingMediaCount === 1 ? '' : 's'}.</p>}
          <div className="admin-product-media-guidance"><span>JPEG, PNG, WebP, GIF, MP4, WebM ou PDF</span><span>{existingMediaCount + mediaFiles.length}/{MAX_MEDIA_FILES} fichiers · 20 Mo maximum par fichier</span></div>
          {mediaFiles.length > 0 && <div className="admin-product-media-list">{mediaFiles.map(({ file, url }, index) => {
            const isImage = file.type.startsWith('image/')
            const isVideo = file.type.startsWith('video/')
            return <article className="admin-product-media-item" key={`${file.name}-${file.lastModified}-${index}`}>
              <div className="admin-product-media-preview">
                {isImage ? <img src={url} alt="" /> : isVideo ? <video src={url} muted preload="metadata" /> : <FileText size={22} aria-hidden="true" />}
                {isVideo && <span><Video size={13} aria-hidden="true" /></span>}
              </div>
              <div className="admin-product-media-file"><strong title={file.name}>{file.name}</strong><small>{(file.size / (1024 * 1024)).toFixed(1)} Mo</small></div>
              <button type="button" className="admin-product-media-remove" aria-label={`Retirer ${file.name}`} disabled={saving} onClick={() => {
                URL.revokeObjectURL(url)
                const next = mediaFiles.filter((_, fileIndex) => fileIndex !== index)
                mediaFilesRef.current = next
                setMediaFiles(next)
              }}><X size={15} aria-hidden="true" /></button>
            </article>
          })}</div>}
        </section>
        {!editingProduct && <section className="admin-product-form-section admin-product-publication-section">
          <header><span>04</span><div><h3>Publication</h3><p>Choisissez si l’offre est visible immédiatement par les agents.</p></div></header>
          <label>Statut de l’offre<select value={form.status} onChange={(event) => { const status = event.target.value as 'BROUILLON' | 'PUBLIE'; setForm((current) => ({ ...current, status })) }}><option value="BROUILLON">Brouillon — publier plus tard</option><option value="PUBLIE">Publier maintenant et notifier les agents</option></select></label>
        </section>}
      </form>
    </Modal>
  </div>
}