import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, Copy, Download, Eye, FileText, Image as ImageIcon, PackageOpen, Search, SlidersHorizontal, UsersRound, Video, X } from 'lucide-react'
import api, { type ContentReaction, type Product } from '../api/client'
import { AdvertisementSidebar } from '../components/ads/AdvertisementSidebar'
import { ContentReactionBar } from '../components/ui/EmojiTools'
import { Modal } from '../components/ui/Modal'
import { useI18n } from '../i18n'
import { getIntlLocale, type Language } from '../utils/locale'
import { notify } from '../utils/toast'
import './ProductsPage.css'

async function copyProductReference(reference: string, t: (text: string) => string) {
  try {
    await navigator.clipboard.writeText(reference)
    notify(`${t('Référence copiée')} ${reference}`, 'success')
  } catch {
    notify(t('Impossible de copier la référence. Vérifiez les autorisations du navigateur.'), 'error')
  }
}

function ProductReferenceCopyButton({ reference }: { reference: string }) {
  const { t } = useI18n()

  return (
    <button
      type="button"
      className="agent-product-reference-copy"
      aria-label={`${t('Copier la référence')} ${reference}`}
      title={t('Copier la référence')}
      onClick={() => void copyProductReference(reference, t)}
    >
      <Copy size={13} aria-hidden="true" />
      <span>{t('Copier')}</span>
    </button>
  )
}

function formatAmount(amount: string | null, language: Language, unavailableLabel: string) {
  if (amount === null) return unavailableLabel
  const locale = getIntlLocale(language)
  return `${new Intl.NumberFormat(locale).format(BigInt(amount))} Ar`
}

function normalizeSearch(value: string, locale: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase(locale)
}

function getProductOptions(products: Product[], field: 'category' | 'domain' | 'sector', locale: string) {
  const values = new Set<string>()
  for (const product of products) {
    const value = product[field]?.trim()
    if (value) values.add(value)
  }
  return [...values].sort((left, right) => left.localeCompare(right, locale))
}

type PriceModeFilter = '' | Product['priceMode']
type CommissionFilter = '' | 'LEAD' | 'SALE' | 'FULL_CYCLE'
type ProductTypeFilter = '' | Product['type']

function getPriceModeFilter(value: string): PriceModeFilter {
  return value === 'FIXED' || value === 'QUOTE' ? value : ''
}

function getCommissionFilter(value: string): CommissionFilter {
  return value === 'LEAD' || value === 'SALE' || value === 'FULL_CYCLE' ? value : ''
}

function getMediaType(fileUrl: string, fileName?: string): 'image' | 'video' | 'pdf' {
  const extensions = [fileName, fileUrl]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase())
  if (extensions.some((extension) => ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension ?? ''))) return 'image'
  if (extensions.some((extension) => ['mp4', 'webm'].includes(extension ?? ''))) return 'video'
  return 'pdf'
}

function ProductCard({
  product,
  language,
  onOpen,
  onReactionChange,
  onReactionError,
}: {
  product: Product
  language: Language
  onOpen: () => void
  onReactionChange: (reactions: ContentReaction[]) => void
  onReactionError: (message: string) => void
}) {
  const { t } = useI18n()
  const price = product.priceMode === 'FIXED'
    ? formatAmount(product.price, language, t('À confirmer'))
    : t('Sur devis')
  const hasQuickSaleCommission = product.salesProcess === 'QUICK' || product.salesProcess === 'BOTH'
  const previewImage = product.files?.find((file) => getMediaType(file.fileUrl, file.fileName) === 'image')

  return (
    <article className="product-card agent-product-card">
      <div className="agent-product-card-banner">
        <span className="agent-product-card-icon"><PackageOpen size={22} aria-hidden="true" /></span>
        <div className="agent-product-card-tags">
          <span className="agent-product-type-badge">{product.type === 'SERVICE' ? t('Service') : t('Produit')}</span>
          {(product.salesProcess === 'QUICK' || product.salesProcess === 'BOTH') && <span className="agent-product-quick-badge">{t('Vente rapide')}</span>}
          {(product.salesProcess === 'ACCOMPANIED' || product.salesProcess === 'BOTH') && <span className="agent-product-accompanied-badge">{t('Vente accompagnée')}</span>}
        </div>
        <span className={`agent-product-price-badge ${product.priceMode === 'QUOTE' ? 'is-quote' : ''}`}>
          {product.priceMode === 'FIXED' ? t('Prix fixe') : t('Sur devis')}
        </span>
        {!!product.files?.length && <span className="agent-product-media-count"><ImageIcon size={13} aria-hidden="true" />{product.files.length} {t('supports')}</span>}
      </div>
      <div className="product-body agent-product-card-body">
        <div className="agent-product-card-overview">
          <div className="agent-product-card-copy">
            <h2>{product.title}</h2>
            <div className="agent-product-reference-row">
              <small className="agent-product-reference">Réf. {product.reference}</small>
              <ProductReferenceCopyButton reference={product.reference} />
            </div>
            <p className="agent-product-card-description">{product.description}</p>
            <div className="agent-product-audience">
              <UsersRound size={17} aria-hidden="true" />
              <div><small>{t('Client idéal')}</small><strong>{product.targetAudience}</strong></div>
            </div>
          </div>
          <div className={`agent-product-card-visual${previewImage ? ' has-image' : ''}`}>
            {previewImage
              ? <img src={previewImage.fileUrl} alt={product.title} loading="lazy" decoding="async" />
              : <div className="agent-product-card-visual-placeholder" aria-hidden="true">
                  <PackageOpen size={34} />
                  <span>{product.category || t(product.type === 'SERVICE' ? 'Service' : 'Produit')}</span>
                </div>}
          </div>
        </div>
        <div className="agent-product-card-price">
          <span>{t('Prix client')}</span>
          <strong>{price}</strong>
        </div>
        <div className="agent-product-card-commissions">
          <div className="agent-product-card-commission-heading"><strong>{t('Vos commissions')}</strong><span>{t('en ariary')}</span></div>
          <ul>
            {product.salesProcess !== 'QUICK' && <>
              <li><span>{t('Lead')}</span><strong>{formatAmount(product.leadCommissionAmount, language, '—')}</strong></li>
              <li><span>{t('Vente')}</span><strong>{formatAmount(product.saleCommissionAmount, language, '—')}</strong></li>
            </>}
            <li><span>{t(product.salesProcess === 'QUICK' ? 'Prospection + vente' : 'Cycle complet')}</span><strong>{formatAmount(product.fullCycleCommissionAmount, language, '—')}</strong></li>
          </ul>
          {hasQuickSaleCommission && <p className="agent-product-unit-commission-note">{t('En vente rapide, la commission « Prospection + vente » est par unité vendue : montant affiché × quantité vendue.')}</p>}
        </div>
        <div className="agent-product-card-engagement">
          <span><Eye size={14} aria-hidden="true" />{product.visitorCount ?? 0} {t((product.visitorCount ?? 0) === 1 ? 'agent unique' : 'agents uniques')}</span>
          <ContentReactionBar
            targetType="PRODUCT"
            targetId={product.id}
            reactions={product.reactions ?? []}
            onChange={onReactionChange}
            onError={onReactionError}
          />
        </div>
        <button type="button" className="agent-product-card-action" onClick={onOpen}>
          {t('Découvrir la fiche commerciale')} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}

export default function ProductsPage() {
  const { language, t } = useI18n()
  const [products, setProducts] = useState<Product[]>([])
  const [query, setQuery] = useState('')
  const [selectedType, setSelectedType] = useState<ProductTypeFilter>('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedDomain, setSelectedDomain] = useState('')
  const [selectedSector, setSelectedSector] = useState('')
  const [selectedPriceMode, setSelectedPriceMode] = useState<PriceModeFilter>('')
  const [selectedCommission, setSelectedCommission] = useState<CommissionFilter>('')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [productActionError, setProductActionError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const locale = getIntlLocale(language)

  useEffect(() => {
    let active = true
    api.products()
      .then((items) => {
        if (active) {
          setProducts(items)
          setLoadError('')
        }
      })
      .catch((caught: unknown) => {
        if (active) setLoadError(caught instanceof Error ? caught.message : t('Impossible de charger le catalogue.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [retryCount, t])

  const categories = useMemo(() => getProductOptions(products, 'category', locale), [products, locale])
  const domains = useMemo(() => getProductOptions(products, 'domain', locale), [products, locale])
  const sectors = useMemo(() => getProductOptions(products, 'sector', locale), [products, locale])
  const filtered = useMemo(() => {
    const searchTerms = normalizeSearch(query.trim(), locale).split(/\s+/).filter(Boolean)
    return products.filter((product) => {
      const matchesType = !selectedType || product.type === selectedType
      const matchesCategory = !selectedCategory || product.category?.trim() === selectedCategory
      const matchesDomain = !selectedDomain || product.domain?.trim() === selectedDomain
      const matchesSector = !selectedSector || product.sector?.trim() === selectedSector
      const matchesPriceMode = !selectedPriceMode || product.priceMode === selectedPriceMode
      const commissionAmount = selectedCommission === 'LEAD'
        ? product.leadCommissionAmount
        : selectedCommission === 'SALE'
          ? product.saleCommissionAmount
          : selectedCommission === 'FULL_CYCLE'
            ? product.fullCycleCommissionAmount
            : null
      const matchesCommission = !selectedCommission || commissionAmount !== null
      const searchableFields = [
        product.title,
        product.description,
        product.domain,
        product.sector,
        product.category,
        product.targetAudience,
        product.salesPitch,
        product.price,
        product.leadCommissionAmount,
        product.saleCommissionAmount,
        product.fullCycleCommissionAmount,
        product.leadCommissionAmount !== null ? t('Lead') : null,
        product.saleCommissionAmount !== null ? t('Vente') : null,
        product.fullCycleCommissionAmount !== null ? t('Prospection + vente') : null,
        product.priceMode === 'FIXED' ? t('Prix fixe') : t('Sur devis'),
      ]
      const searchableValues = searchableFields
        .filter((value): value is string => Boolean(value))
        .map((value) => normalizeSearch(value, locale))
      const matchesSearch = searchTerms.every((term) => searchableValues.some((value) => value.includes(term)))
      return matchesType && matchesCategory && matchesDomain && matchesSector && matchesPriceMode && matchesCommission && matchesSearch
    })
  }, [products, query, selectedType, selectedCategory, selectedDomain, selectedSector, selectedPriceMode, selectedCommission, locale, t])

  const clearFilters = () => {
    setQuery('')
    setSelectedType('')
    setSelectedCategory('')
    setSelectedDomain('')
    setSelectedSector('')
    setSelectedPriceMode('')
    setSelectedCommission('')
  }
  const activeFilterCount = [selectedType, selectedCategory, selectedDomain, selectedSector, selectedPriceMode, selectedCommission].filter(Boolean).length
  const hasActiveFilters = activeFilterCount > 0 || Boolean(query.trim())
  const retryLoading = () => {
    setLoading(true)
    setLoadError('')
    setRetryCount((current) => current + 1)
  }
  const updateProductReactions = (productId: number, reactions: ContentReaction[]) => {
    setProductActionError('')
    setProducts((current) => current.map((product) => product.id === productId ? { ...product, reactions } : product))
    setSelected((current) => current?.id === productId ? { ...current, reactions } : current)
  }
  const openProduct = async (product: Product) => {
    setSelected(product)
    setProductActionError('')
    try {
      const visitorCount = await api.registerProductView(product.id)
      setProducts((current) => current.map((item) => item.id === product.id ? { ...item, visitorCount } : item))
      setSelected((current) => current?.id === product.id ? { ...current, visitorCount } : current)
    } catch (caught) {
      setProductActionError(caught instanceof Error ? caught.message : t('Impossible d’enregistrer la visite.'))
    }
  }

  return (
    <div className="agent-products-page">
      <section className="agent-products-hero">
        <div className="agent-products-hero-copy">
          <p className="eyebrow">{t('RESSOURCES COMMERCIALES')}</p>
          <h1>{t('Produits et services à proposer')}</h1>
          <p>{t('Consultez les offres, les prix et les commissions.')}</p>
        </div>
        <div className="agent-products-total">
          <span><PackageOpen size={20} aria-hidden="true" /></span>
          <div><strong>{loading || loadError ? '—' : products.length}</strong><small>{loadError ? t('Catalogue indisponible') : products.length === 1 ? t('offre disponible') : t('offres disponibles')}</small></div>
        </div>
      </section>

      <div className="agent-products-content-layout">
      <div className="agent-products-main-column">
      <section className="agent-products-toolbar" aria-label={t('Recherche dans le catalogue')}>
        <div className="agent-products-search-group">
          <div className="agent-products-search-heading">
            <label htmlFor="agent-product-search">{t('Rechercher une offre')}</label>
            <span aria-live="polite" aria-atomic="true">{loading ? '…' : `${filtered.length} ${t(filtered.length === 1 ? 'offre affichée' : 'offres affichées')}`}</span>
          </div>
          <div className="agent-products-search">
            <Search size={18} aria-hidden="true" />
            <input
              id="agent-product-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('Rechercher une offre, un secteur ou un besoin...')}
            />
            {query && <button type="button" className="agent-products-search-clear" aria-label={t('Effacer la recherche')} onClick={() => setQuery('')}><X size={15} aria-hidden="true" /></button>}
          </div>
          <p className="agent-products-search-help">{t('Recherche dans les domaines, besoins clients, arguments, prix et commissions.')}</p>
        </div>
        <div className="agent-product-type-filters" role="group" aria-label={t('Filtrer par type')}>
          {[
            { value: '' as const, label: t('Tous'), count: products.length },
            { value: 'SERVICE' as const, label: t('Services'), count: products.filter((product) => product.type === 'SERVICE').length },
            { value: 'PRODUCT' as const, label: t('Produits'), count: products.filter((product) => product.type === 'PRODUCT').length },
          ].map((option) => (
            <button key={option.value || 'ALL'} type="button" className={selectedType === option.value ? 'is-active' : ''} aria-pressed={selectedType === option.value} onClick={() => setSelectedType(option.value)}>
              {option.label}<span>{option.count}</span>
            </button>
          ))}
        </div>
        {categories.length > 0 && <label className="agent-product-category-select">
          <span>{t('Catégorie')}</span>
          <div className="agent-product-category-control">
            <select aria-label={t('Filtrer par catégorie')} value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
              <option value="">{t('Toutes')}</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <ChevronDown size={17} aria-hidden="true" />
          </div>
        </label>}
        <div className="agent-products-filter-actions">
          <button
            type="button"
            className={`agent-products-filter-toggle ${showAdvancedFilters ? 'is-open' : ''}`}
            aria-expanded={showAdvancedFilters}
            aria-controls="agent-products-advanced-filters"
            onClick={() => setShowAdvancedFilters((open) => !open)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {t('Filtres détaillés')}
            {activeFilterCount > 0 && <span className="agent-products-filter-count">{activeFilterCount}</span>}
            <ChevronDown size={15} aria-hidden="true" className="agent-products-filter-chevron" />
          </button>
          {hasActiveFilters && <button type="button" className="agent-products-clear-filters" onClick={clearFilters}>{t('Effacer les filtres')}</button>}
        </div>
        <div id="agent-products-advanced-filters" className="agent-products-filter-panel" hidden={!showAdvancedFilters}>
          <label className="agent-product-filter-field">
            <span>{t('Domaine')}</span>
            <select value={selectedDomain} onChange={(event) => setSelectedDomain(event.target.value)}>
              <option value="">{t('Tous les domaines')}</option>
              {domains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
            </select>
          </label>
          <label className="agent-product-filter-field">
            <span>{t('Secteur')}</span>
            <select value={selectedSector} onChange={(event) => setSelectedSector(event.target.value)}>
              <option value="">{t('Tous les secteurs')}</option>
              {sectors.map((sector) => <option key={sector} value={sector}>{sector}</option>)}
            </select>
          </label>
          <label className="agent-product-filter-field">
            <span>{t('Mode de prix')}</span>
            <select value={selectedPriceMode} onChange={(event) => setSelectedPriceMode(getPriceModeFilter(event.target.value))}>
              <option value="">{t('Tous les modes de prix')}</option>
              <option value="FIXED">{t('Prix fixe')}</option>
              <option value="QUOTE">{t('Sur devis')}</option>
            </select>
          </label>
          <label className="agent-product-filter-field">
            <span>{t('Type de commission')}</span>
            <select value={selectedCommission} onChange={(event) => setSelectedCommission(getCommissionFilter(event.target.value))}>
              <option value="">{t('Tous les types')}</option>
              <option value="LEAD">{t('Lead')}</option>
              <option value="SALE">{t('Vente')}</option>
              <option value="FULL_CYCLE">{t('Prospection + vente')}</option>
            </select>
          </label>
        </div>
      </section>

      {loading ? <div className="agent-products-state"><span className="ui-spinner" aria-hidden="true" /><p>{t('Chargement du catalogue...')}</p></div>
        : loadError ? <div className="agent-products-state is-error" role="alert"><PackageOpen size={24} aria-hidden="true" /><p>{loadError}</p><button type="button" className="outline-button" onClick={retryLoading}>{t('Réessayer')}</button></div>
          : products.length === 0 ? <div className="agent-products-state"><PackageOpen size={28} aria-hidden="true" /><h2>{t('Aucune offre n’est encore disponible.')}</h2><p>{t('Les nouvelles offres publiées par l’administration apparaîtront ici.')}</p></div>
            : filtered.length === 0 ? <div className="agent-products-state"><Search size={26} aria-hidden="true" /><h2>{t('Aucun résultat pour cette recherche.')}</h2><p>{t('Essayez de modifier votre recherche ou vos filtres.')}</p><button type="button" className="outline-button" onClick={clearFilters}>{t('Effacer les filtres')}</button></div>
              : <div className="product-grid agent-product-grid">
                {filtered.map((product) => <ProductCard
                  key={product.id}
                  product={product}
                  language={language}
                  onOpen={() => void openProduct(product)}
                  onReactionChange={(reactions) => updateProductReactions(product.id, reactions)}
                  onReactionError={setProductActionError}
                />)}
              </div>}
      {productActionError && <p className="agent-product-action-error" role="alert">{productActionError}</p>}
      </div>
      <AdvertisementSidebar />
      </div>

      <Modal
        open={selected !== null}
        title={selected?.title ?? ''}
        onClose={() => setSelected(null)}
        className="agent-product-details-modal"
        footer={<div className="agent-product-detail-footer"><p>{t('Les commissions sont fixées pour chaque offre.')}</p><button type="button" className="primary-button" onClick={() => setSelected(null)}>{t('J’ai compris')}</button></div>}
      >
        {selected && <div className="agent-product-detail-content">
          <div className="agent-product-detail-intro">
            <p className="eyebrow">{t('FICHE COMMERCIALE')}</p>
            <div className="agent-product-detail-tags">
              <span className="agent-product-detail-type">{selected.type === 'SERVICE' ? t('Service') : t('Produit')}</span>
              <span className="agent-product-detail-reference">
                Réf. {selected.reference}
                <ProductReferenceCopyButton reference={selected.reference} />
              </span>
              {selected.domain && <span>{selected.domain}</span>}
              {selected.sector && <span>{selected.sector}</span>}
              {selected.category && <span>{selected.category}</span>}
            </div>
            <div className="agent-product-detail-engagement">
              <span><Eye size={15} aria-hidden="true" />{selected.visitorCount ?? 0} {t((selected.visitorCount ?? 0) === 1 ? 'agent unique' : 'agents uniques')}</span>
              <ContentReactionBar
                targetType="PRODUCT"
                targetId={selected.id}
                reactions={selected.reactions ?? []}
                onChange={(reactions) => updateProductReactions(selected.id, reactions)}
                onError={setProductActionError}
              />
            </div>
            {productActionError && <p className="agent-product-action-error" role="alert">{productActionError}</p>}
            <p>{selected.description}</p>
          </div>

          <section className="agent-product-detail-price">
            <div><small>{t('Prix client')}</small><strong>{selected.priceMode === 'FIXED'
              ? formatAmount(selected.price, language, t('À confirmer'))
              : t('Sur devis')}</strong></div>
            <p>{selected.priceMode === 'FIXED' ? t('Prix affiché au client') : t('Le prix sera déterminé après étude du besoin.')}</p>
          </section>

          <section className="agent-product-detail-section">
            <div className="agent-product-detail-section-heading"><span>01</span><div><h3>{t('Client idéal')}</h3><p>{t('À qui proposer cette offre')}</p></div></div>
            <p>{selected.targetAudience || t('À préciser')}</p>
          </section>

          <section className="agent-product-detail-pitch">
            <div className="agent-product-detail-section-heading"><span>02</span><div><h3>{t('Comment présenter la solution')}</h3><p>{t('Piste de présentation proposée par l’entreprise.')}</p></div></div>
            <p>{selected.salesPitch || t('Aucun argumentaire n’a été renseigné.')}</p>
          </section>

          <section className="agent-product-detail-commissions">
            <div className="agent-product-detail-section-heading"><span>03</span><div><h3>{t('Votre rémunération')}</h3><p>{t('Le montant dépend du parcours réalisé.')}</p></div></div>
            {(selected.salesProcess === 'QUICK' || selected.salesProcess === 'BOTH') && <p className="agent-product-unit-commission-note">{t('En vente rapide, la commission « Prospection + vente » est par unité vendue : montant affiché × quantité vendue.')}</p>}
            <div className="agent-product-detail-commission-grid">
              {selected.salesProcess !== 'QUICK' && <>
                <article><small>{t('Lead')}</small><strong>{formatAmount(selected.leadCommissionAmount, language, t('À confirmer'))}</strong><span>{t('Fournisseur du prospect')}</span></article>
                <article><small>{t('Vente')}</small><strong>{formatAmount(selected.saleCommissionAmount, language, t('À confirmer'))}</strong><span>{t('Agent closeur')}</span></article>
              </>}
              <article><small>{t(selected.salesProcess === 'QUICK' ? 'Prospection + vente' : 'Cycle complet')}</small><strong>{formatAmount(selected.fullCycleCommissionAmount, language, t('À confirmer'))}</strong><span>{t('Agent réalisant tout le cycle')}</span></article>
            </div>
          </section>
          {!!selected.files?.length && <section className="agent-product-detail-media">
            <div className="agent-product-detail-section-heading"><span>04</span><div><h3>{t('Supports de présentation')}</h3><p>{t('Des ressources prêtes à partager avec vos clients.')}</p></div></div>
            <div className="agent-product-detail-media-grid">
              {selected.files.map((file) => {
                const mediaType = getMediaType(file.fileUrl, file.fileName)
                return <article className={`agent-product-media-card is-${mediaType}`} key={file.id}>
                  {mediaType === 'image'
                    ? <a className="agent-product-media-image" href={file.fileUrl} target="_blank" rel="noreferrer" aria-label={`${t('Ouvrir le visuel')} : ${file.fileName}`}><img src={file.fileUrl} alt={file.fileName} loading="lazy" /></a>
                    : mediaType === 'video'
                      ? <video src={file.fileUrl} controls preload="metadata" aria-label={file.fileName}>{t('Votre navigateur ne prend pas en charge la lecture vidéo.')}</video>
                      : <a className="agent-product-media-document" href={file.fileUrl} target="_blank" rel="noreferrer"><span><FileText size={24} aria-hidden="true" /></span><strong>{file.fileName}</strong><small>{t('Présentation PDF')}</small><Download size={17} aria-hidden="true" /></a>}
                  {mediaType !== 'pdf' && <p title={file.fileName}>{mediaType === 'video' ? <Video size={13} aria-hidden="true" /> : <ImageIcon size={13} aria-hidden="true" />}{file.fileName}</p>}
                </article>
              })}
            </div>
          </section>}
        </div>}
      </Modal>
    </div>
  )
}
