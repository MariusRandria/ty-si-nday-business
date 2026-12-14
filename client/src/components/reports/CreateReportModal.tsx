import { useId, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import api, { type NewReportInput, type Product, type SessionUser } from '../../api/client'
import type { ReportType } from '../../types/report'
import useCommissionAmounts from '../../hooks/useCommissionAmounts'
import { notify } from '../../utils/toast'
import { useI18n } from '../../i18n'
import { getIntlLocale } from '../../utils/locale'

const REPORT_TYPES: { value: ReportType; label: string; description: string; requirement: string }[] = [
  {
    value: 'LEAD',
    label: 'Apport de contact (Lead)',
    description: 'Vous trouvez un prospect ; notre équipe négocie et conclut la vente.',
    requirement: 'Montant fournisseur fixé pour cette offre, après signature.',
  },
  {
    value: 'PROVIDED_CONTACT',
    label: 'Vente d’un contact fourni',
    description: 'Vous vendez à un contact transmis par Ty sy Nday avec votre code promo.',
    requirement: 'Montant closeur fixé pour cette offre, après signature.',
  },
  {
    value: 'FULL_CYCLE',
    label: 'Prospection + vente',
    description: 'Vous trouvez le prospect et réalisez vous-même la vente.',
    requirement: 'Montant fixé pour cette offre, après signature.',
  },
]

function getLocalDateTime() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

export default function CreateReportModal({ onClose, onSaved, user }: { onClose: () => void; onSaved: () => void; user: SessionUser }) {
  const { language, t } = useI18n()
  const productReferenceInputId = useId()
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [productReference, setProductReference] = useState('')
  const [searchingProduct, setSearchingProduct] = useState(false)
  const [productSearchMessage, setProductSearchMessage] = useState('')
  const commissionState = useCommissionAmounts()
  const [form, setForm] = useState<NewReportInput>({
    productId: 0,
    customServiceDescription: '',
    companyName: '',
    city: '',
    address: '',
    contactName: '',
    contactRole: '',
    contactPhone: '',
    contactEmail: '',
    contactType: 'PRESENTIEL',
    reportNature: 'CONTACT',
    reportType: 'LEAD',
    meetingAt: getLocalDateTime(),
    summary: '',
    interestLevel: 'MOYEN',
    nextStep: '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedType = REPORT_TYPES.find((type) => type.value === form.reportType) ?? REPORT_TYPES[0]
  function productCommissionAmount(reportType: ReportType): number | null {
    if (!selectedProduct) return null
    const rawAmount = reportType === 'LEAD'
      ? selectedProduct.leadCommissionAmount
      : reportType === 'PROVIDED_CONTACT'
        ? selectedProduct.saleCommissionAmount
        : selectedProduct.fullCycleCommissionAmount
    if (rawAmount === null) return null
    const amount = Number(rawAmount)
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
  }
  function commissionForType(reportType: ReportType): number | null {
    return productCommissionAmount(reportType)
      ?? (commissionState.status === 'ready' ? commissionState.amounts[reportType] : null)
  }
  const estimatedCommission = commissionForType(form.reportType)
  const hasProductCommissionSchedule = Boolean(selectedProduct
    && selectedProduct.leadCommissionAmount !== null
    && selectedProduct.saleCommissionAmount !== null
    && selectedProduct.fullCycleCommissionAmount !== null)
  const promoCode = `TSN-${String(user.id).padStart(6, '0')}`

  async function searchProduct() {
    const reference = productReference.trim().toUpperCase()
    if (!/^PRD-\d{6,10}$/.test(reference)) {
      setProductSearchMessage(t('Saisissez une référence au format PRD-000001.'))
      return
    }
    setSearchingProduct(true)
    setProductSearchMessage('')
    try {
      const product = await api.searchProductByReference(reference)
      if (!product) {
        setSelectedProduct(null)
        setProductSearchMessage(t('Aucune offre publiée compatible avec la vente accompagnée ne correspond à cette référence.'))
        return
      }
      setSelectedProduct(product)
      setForm((current) => ({ ...current, productId: product.id, customServiceDescription: '' }))
      setProductReference(product.reference)
    } catch (caught) {
      setProductSearchMessage(caught instanceof Error ? t(caught.message) : t('Impossible de rechercher cette référence.'))
    } finally {
      setSearchingProduct(false)
    }
  }

  function chooseCustomService() {
    setSelectedProduct(null)
    setProductReference('')
    setProductSearchMessage('')
    update('productId', null)
  }

  function update(field: keyof NewReportInput, value: string | number | null) {
    setForm((current) => ({ ...current, [field]: value }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.productId === 0) {
      setError(t('Choisissez un produit du catalogue ou une prestation sur mesure.'))
      return
    }

    setSaving(true)
    setError('')
    try {
      await api.createReport({
        ...form,
        customServiceDescription: form.productId === null ? form.customServiceDescription?.trim() : undefined,
        companyName: form.companyName.trim(),
        contactPhone: form.contactPhone.trim(),
        contactEmail: form.contactEmail?.trim(),
        summary: form.summary.trim(),
        nextStep: form.nextStep?.trim() || undefined,
      })
      notify(t('Rapport enregistré avec succès.'), 'success')
      onSaved()
      onClose()
    } catch (caught) {
      const message = caught instanceof Error ? t(caught.message) : t('Une erreur est survenue.')
      notify(message, 'error')
      setError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop report-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="modal report-modal" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} disabled={saving} aria-label={t('Fermer')}>×</button>
        <p className="eyebrow">{t('NOUVELLE DÉMARCHE')}</p>
        <h2>{t('Créer un rapport')}</h2>
        <p className="modal-intro">{t('Choisissez le mode de collaboration utilisé pour cette vente. La rémunération est due après signature du contrat et validation par l’administration.')}</p>

        <fieldset className="report-nature-fieldset">
          <legend>{t('Type de collaboration')} *</legend>
          <div className="report-nature-options">
            {REPORT_TYPES.map((type) => (
              <label className={`report-nature-option${form.reportType === type.value ? ' selected' : ''}`} key={type.value}>
                <input
                  type="radio"
                  name="reportType"
                  value={type.value}
                  checked={form.reportType === type.value}
                  onChange={() => {
                    update('reportType', type.value)
                    update('reportNature', type.value === 'LEAD' ? 'CONTACT' : 'CONTRAT')
                  }}
                  required
                />
                <span className="report-nature-title">{t(type.label)}</span>
                <span className="report-nature-description">{t(type.description)}</span>
                <strong className="report-nature-amount">{commissionForType(type.value) === null ? t('Montant indisponible') : `${commissionForType(type.value)!.toLocaleString(getIntlLocale(language))} Ar`}</strong>
                <small className="report-nature-description">{t(type.requirement)}</small>
              </label>
            ))}
          </div>
          {!hasProductCommissionSchedule && commissionState.status === 'error' && <p className="form-error" role="alert">{t(commissionState.error)}. {t('Le montant sera recalculé par le serveur à la validation.')}</p>}
          {!hasProductCommissionSchedule && commissionState.status === 'ready' && commissionState.error && <p className="form-error" role="alert">{t('Actualisation des commissions impossible :')} {t(commissionState.error)}. {t('Les derniers montants chargés restent affichés.')}</p>}
          <p className="commission-note">{t('Le montant dépend de l’offre choisie et sera crédité après signature du contrat et validation par l’administration.')}</p>
          {form.reportType !== 'LEAD' && <div className="report-promo-code"><span>{t('Votre code promo à utiliser sur la vente')}</span><strong>{promoCode}</strong></div>}
        </fieldset>

        <div className="report-form-section">
          <h3>{t('Client et offre')}</h3>
          <label htmlFor={productReferenceInputId}>{t('Référence du produit')}{form.productId === null ? '' : ' *'}</label>
          <div className="report-product-reference-search">
            <input
              id={productReferenceInputId}
              type="text"
              required={form.productId === 0}
              value={productReference}
              disabled={searchingProduct}
              placeholder="PRD-000001"
              aria-describedby={productSearchMessage ? `${productReferenceInputId}-message` : undefined}
              onChange={(event) => {
                setProductReference(event.target.value)
                setSelectedProduct(null)
                setProductSearchMessage('')
                update('productId', 0)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void searchProduct()
                }
              }}
            />
            <button type="button" className="outline-button" disabled={searchingProduct || !productReference.trim()} onClick={() => void searchProduct()}>
              <Search size={16} aria-hidden="true" />{searchingProduct ? t('Recherche...') : t('Rechercher')}
            </button>
          </div>
          <p className="commission-note">{t('Seules les offres configurées pour la vente accompagnée ou les deux parcours peuvent être sélectionnées.')}</p>
          {productSearchMessage && <p className="form-error" id={`${productReferenceInputId}-message`} role="alert">{productSearchMessage}</p>}
          {selectedProduct && <div className="report-product-reference-result" role="status">
            <strong>{selectedProduct.reference}</strong><span>{selectedProduct.title}</span>
          </div>}
          <button type="button" className="outline-button report-custom-service-button" onClick={chooseCustomService}>
            {t('Choisir une prestation sur mesure')}
          </button>
          {form.productId === null && <p className="commission-note">{t('Prestation sur mesure sélectionnée.')}</p>}
          {selectedProduct && <p className="commission-note">{t('Prix de l’offre')} : {selectedProduct.priceMode === 'FIXED' && selectedProduct.price !== null
            ? `${Number(selectedProduct.price).toLocaleString(getIntlLocale(language))} Ar`
            : t('Sur devis')}</p>}
          {form.productId === null && <label>{t('Décrivez la prestation sur mesure')} *
            <textarea required minLength={5} maxLength={2000} value={form.customServiceDescription ?? ''} onChange={(event) => update('customServiceDescription', event.target.value)} placeholder={t('Ex. développement d’une application métier adaptée aux besoins du client')} />
          </label>}
          <label>{t('Nom de l’entreprise')} *
            <input required minLength={2} maxLength={255} value={form.companyName} onChange={(event) => update('companyName', event.target.value)} placeholder={t('Ex. Atelier Miora')} />
          </label>
          <div className="form-row">
            <label>{t('Ville')} *<input required minLength={2} maxLength={100} value={form.city} onChange={(event) => update('city', event.target.value)} placeholder="Antananarivo" /></label>
            <label>{t('Type de contact')} *
              <select required value={form.contactType} onChange={(event) => update('contactType', event.target.value as NewReportInput['contactType'])}>
                <option value="PRESENTIEL">{t('Présentiel')}</option><option value="APPEL">{t('Appel')}</option><option value="VISIO">{t('Visio')}</option>
              </select>
            </label>
          </div>
          <label>{t('Adresse')} *<input required minLength={2} maxLength={255} value={form.address} onChange={(event) => update('address', event.target.value)} placeholder={t('Adresse ou lieu de rencontre')} /></label>
        </div>

        <div className="report-form-section">
          <h3>{t('Personne contactée')}</h3>
          <div className="form-row">
            <label>{t('Nom du contact')} *<input required minLength={2} maxLength={150} value={form.contactName} onChange={(event) => update('contactName', event.target.value)} /></label>
            <label>{t('Fonction')} *<input required minLength={2} maxLength={100} value={form.contactRole} onChange={(event) => update('contactRole', event.target.value)} placeholder={t('Ex. Responsable achats')} /></label>
          </div>
          <div className="form-row">
            <label>{t('Téléphone')} *<input required minLength={7} maxLength={30} value={form.contactPhone} onChange={(event) => update('contactPhone', event.target.value)} /></label>
            <label>{t('Email')}<input type="email" maxLength={255} value={form.contactEmail} onChange={(event) => update('contactEmail', event.target.value)} /></label>
          </div>
        </div>

        <div className="report-form-section">
          <h3>{t('Résultat de la démarche')}</h3>
          <div className="form-row">
            <label>{t('Date de la démarche')} *
              <input type="datetime-local" required value={form.meetingAt} onChange={(event) => update('meetingAt', event.target.value)} />
            </label>
            <label>{t('Niveau d’intérêt')} *
              <select required value={form.interestLevel} onChange={(event) => update('interestLevel', event.target.value as NewReportInput['interestLevel'])}>
                <option value="FAIBLE">{t('Faible')}</option><option value="MOYEN">{t('Moyen')}</option><option value="FORT">{t('Fort')}</option>
              </select>
            </label>
          </div>
          <label>{t('Compte rendu')} *
            <textarea required minLength={10} maxLength={5000} value={form.summary} onChange={(event) => update('summary', event.target.value)} placeholder={`${t('Décrivez la démarche et l’avancement pour le type')} « ${t(selectedType.label)} »...`} />
          </label>
          <label>{t('Prochaine étape')}
            <input maxLength={2000} value={form.nextStep ?? ''} onChange={(event) => update('nextStep', event.target.value)} placeholder={t('Ex. Rappeler le client mardi')} />
          </label>
        </div>

        <div className="commission-total"><span>{t('Commission potentielle')}</span><strong>{estimatedCommission === null ? t('Indisponible') : `${estimatedCommission.toLocaleString(getIntlLocale(language))} Ar`}</strong></div>
        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={saving}>{t('Annuler')}</button>
          <button className="primary-button" disabled={saving}>
            {saving ? t('Enregistrement...') : t('Enregistrer le rapport')}
          </button>
        </div>
      </form>
    </div>
  )
}