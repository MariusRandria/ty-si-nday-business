import { useCallback, useState, type InputHTMLAttributes } from 'react'
import { LockKeyhole, Mail, MapPin, Phone, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import api, { type SessionUser } from '../api/client'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { Checkbox } from '../components/ui/Checkbox'
import { Input } from '../components/ui/Input'
import { GoogleSignInButton } from '../components/ui/GoogleSignInButton'
import loginImage from '../assets/loginn.png'
import './auth-brand.css'

type Props = { onLogin: (token: string, user: SessionUser) => boolean; portal: 'agent' | 'admin' }

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; icon: LucideIcon }

function AuthInput({ icon: Icon, ...props }: AuthInputProps) {
  return (
    <div className="auth-input-wrap">
      <Icon size={16} aria-hidden="true" />
      <Input {...props} />
    </div>
  )
}

export default function AuthPage({ onLogin, portal }: Props) {
  const [audience, setAudience] = useState<'agent' | 'admin'>(portal)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [forgotPassword, setForgotPassword] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', firstName: '', lastName: '', phone: '', city: '', consent: false })
  const [consentTouched, setConsentTouched] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [pendingRegistrationEmail, setPendingRegistrationEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [registrationStep, setRegistrationStep] = useState(1)
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''

  const update = (field: keyof typeof form, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (mode === 'register' && audience === 'agent' && !pendingRegistrationEmail && registrationStep === 1) {
      continueRegistration()
      return
    }
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (mode === 'login' && forgotPassword) {
        setMessage(await api.requestPasswordReset(form.email.trim()))
      } else if (mode === 'login') {
        const result = await api.login(form.email, form.password)
        if (!onLogin(result.token, result.user)) throw new Error(portal === 'admin' ? 'Ce compte n’a pas les droits administrateur.' : 'Connectez-vous avec un compte agent sur ce portail.')
      } else if (pendingRegistrationEmail) {
        const result = await api.verifyRegistrationOtp(pendingRegistrationEmail, otpCode.trim())
        setMessage(result)
        setPendingRegistrationEmail('')
        setOtpCode('')
        setMode('login')
      } else {
        if (form.phone.trim().length < 7) throw new Error('Le téléphone doit contenir au moins 7 caractères.')
        if (form.city.trim().length < 2) throw new Error('La ville est obligatoire.')
        if (!form.consent) throw new Error('Vous devez accepter les conditions d’utilisation.')
        const result = await api.register({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          password: form.password,
          consent: true,
        })
        setForm((current) => ({ ...current, password: '' }))
        setPendingRegistrationEmail(result.email)
        setMessage(result.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Une erreur est survenue.')
    } finally {
      setLoading(false)
    }
  }

  const submitGoogleCredential = useCallback(async (credential: string) => {
    if (loading) return
    setError('')
    setMessage('')
    setLoading(true)
    try {
      const result = await api.googleAuth({
        credential,
        ...(mode === 'register' ? {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          consent: form.consent,
        } : {}),
      })
      if (result.kind === 'OTP_PENDING') {
        setPendingRegistrationEmail(result.email)
        setOtpCode('')
        setMessage(result.message)
        return
      }
      if (!onLogin(result.token, result.user)) {
        throw new Error(portal === 'admin' ? 'La connexion Google est réservée aux comptes agent.' : 'Ce compte n’a pas accès à cet espace.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Connexion Google impossible.')
    } finally {
      setLoading(false)
    }
  }, [form, loading, mode, onLogin, portal])

  async function resendRegistrationCode() {
    if (!pendingRegistrationEmail || loading) return
    setError('')
    setMessage('')
    setLoading(true)
    try {
      setMessage(await api.resendRegistrationOtp(pendingRegistrationEmail))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Le renvoi du code a échoué.')
    } finally {
      setLoading(false)
    }
  }

  function restartRegistration() {
    setPendingRegistrationEmail('')
    setOtpCode('')
    setMessage('')
    setError('')
    setRegistrationStep(1)
  }

  function continueRegistration() {
    setError('')
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError('Le prénom et le nom sont obligatoires.')
      return
    }
    if (form.phone.trim().length < 7) {
      setError('Le téléphone doit contenir au moins 7 caractères.')
      return
    }
    if (form.city.trim().length < 2) {
      setError('La ville est obligatoire.')
      return
    }
    setRegistrationStep(2)
  }

  return (
    <main className={`auth-shell auth-login-page auth-${audience} auth-mode-${mode}`}>
      <section className="auth-visual" aria-hidden="true">
        <div className="auth-visual-copy">
          <span className="auth-visual-eyebrow">Ty Sy Nday Business</span>
          <h1 className="auth-visual-title">Votre activité, <span>au même endroit.</span></h1>
          <p className="auth-visual-description">Suivez vos dossiers, vos commissions et vos échanges avec le réseau.</p>
        </div>
        <div className="auth-visual-art">
          <img className="auth-visual-image" src={loginImage} alt="" />
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-audience" role="tablist" aria-label="Choisir le portail">
            <button type="button" role="tab" aria-selected={audience === 'agent'} className={audience === 'agent' ? 'active' : ''} onClick={() => { setAudience('agent'); setMode('login'); setForgotPassword(false); restartRegistration() }}>Espace agent</button>
            <button type="button" role="tab" aria-selected={audience === 'admin'} className={audience === 'admin' ? 'active' : ''} onClick={() => { setAudience('admin'); setMode('login'); setForgotPassword(false); restartRegistration() }}>Administration</button>
          </div>
          <span className="auth-kicker">{forgotPassword ? 'Récupération du compte' : audience === 'admin' ? 'Accès administrateur' : mode === 'login' ? 'Espace sécurisé' : pendingRegistrationEmail ? 'Vérifier votre adresse email' : `Inscription · étape ${registrationStep} sur 2`}</span>
          <h2>{forgotPassword ? 'Mot de passe oublié' : audience === 'admin' ? 'Administration' : mode === 'login' ? 'Se connecter à TY SY NDAY' : pendingRegistrationEmail ? 'Confirmez votre email' : 'Créer un compte'}</h2>
          <p className="auth-intro">{forgotPassword ? 'Saisissez votre adresse email. Si un compte actif y est associé, vous recevrez un lien de réinitialisation.' : audience === 'admin' ? 'Réservé aux administrateurs autorisés.' : mode === 'login' ? 'Bon retour parmi nous' : pendingRegistrationEmail ? `Saisissez le code à 6 chiffres envoyé à ${pendingRegistrationEmail}.` : registrationStep === 1 ? 'Renseignez vos coordonnées pour commencer.' : 'Ajoutez votre email et choisissez un mot de passe.'}</p>
          <form onSubmit={submit}>
            {mode === 'login' && forgotPassword ? <>
              <AuthInput icon={Mail} name="email" type="email" label="Adresse email" placeholder="Adresse email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} required />
              {error && <Alert tone="error">{error}</Alert>}
              {message && <Alert tone="success">{message}</Alert>}
              <Button type="submit" loading={loading} className="auth-submit">Envoyer le lien</Button>
            </> : mode === 'register' && audience === 'agent' && !pendingRegistrationEmail ? <>
              {registrationStep === 1 ? <>
                <div className="auth-row"><AuthInput icon={UserRound} name="firstName" label="Prénom" placeholder="Prénom" value={form.firstName} onChange={(event) => update('firstName', event.target.value)} required /><AuthInput icon={UserRound} name="lastName" label="Nom" placeholder="Nom" value={form.lastName} onChange={(event) => update('lastName', event.target.value)} required /></div>
                <div className="auth-row"><AuthInput icon={Phone} name="phone" label="Téléphone" placeholder="Téléphone" value={form.phone} onChange={(event) => update('phone', event.target.value)} required /><AuthInput icon={MapPin} name="city" label="Ville" placeholder="Ville" value={form.city} onChange={(event) => update('city', event.target.value)} required /></div>
                {error && <Alert tone="error">{error}</Alert>}
                <Button type="button" className="auth-submit" onClick={continueRegistration}>Continuer</Button>
              </> : <>
                <button type="button" className="auth-back-link" onClick={() => { setRegistrationStep(1); setError('') }}>Modifier mes coordonnées</button>
                <AuthInput icon={Mail} name="email" type="email" label="Adresse email" placeholder="Adresse email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} required />
                <AuthInput icon={LockKeyhole} name="password" type="password" label="Mot de passe" placeholder="Mot de passe" autoComplete="new-password" minLength={8} value={form.password} onChange={(event) => update('password', event.target.value)} required />
                <div className="auth-check">
                  <Checkbox
                    checked={form.consent}
                    onChange={(event) => update('consent', event.target.checked)}
                    onInvalid={(event) => {
                      event.preventDefault()
                      setConsentTouched(true)
                      event.currentTarget.focus()
                    }}
                    aria-invalid={consentTouched && !form.consent ? true : undefined}
                    required
                    label="J’accepte les conditions générales d’utilisation et reconnais avoir lu la politique de confidentialité."
                  />
                  {consentTouched && !form.consent && <Alert tone="error" className="auth-consent-error">Vous devez accepter les conditions d’utilisation.</Alert>}
                </div>
                {error && <Alert tone="error">{error}</Alert>}
                <Button type="submit" loading={loading} className="auth-submit">Recevoir un code de vérification</Button>
              </>}
            </> : <>
              {mode === 'register' && pendingRegistrationEmail
                ? <Input name="otpCode" label="Code de vérification" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otpCode} onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
                : <>
                  <AuthInput icon={Mail} name="email" type="email" label="Adresse email" placeholder="Adresse email" autoComplete="email" value={form.email} onChange={(event) => update('email', event.target.value)} required />
                  <AuthInput icon={LockKeyhole} name="password" type="password" label="Mot de passe" placeholder="Mot de passe" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} value={form.password} onChange={(event) => update('password', event.target.value)} required />
                </>}
              {mode === 'login' && !forgotPassword && <button type="button" className="auth-forgot-link" onClick={() => { setForgotPassword(true); setError(''); setMessage('') }}>Mot de passe oublié ?</button>}
              {error && <Alert tone="error">{error}</Alert>}
              {message && <Alert tone="success">{message}</Alert>}
              <Button type="submit" loading={loading} className="auth-submit">{audience === 'admin' ? 'Ouvrir l’administration' : mode === 'login' ? 'Se connecter' : pendingRegistrationEmail ? 'Vérifier et confirmer' : 'Recevoir un code de vérification'}</Button>
            </>}
          </form>
          {mode === 'login' && forgotPassword && <button type="button" className="auth-back-link" onClick={() => { setForgotPassword(false); setError(''); setMessage('') }}>Retour à la connexion</button>}
          {audience === 'agent' && mode === 'register' && pendingRegistrationEmail && <>
            <Button type="button" variant="secondary" disabled={loading} className="auth-submit" onClick={() => void resendRegistrationCode()}>Renvoyer le code</Button>
            <Button type="button" variant="secondary" disabled={loading} className="auth-submit" onClick={restartRegistration}>Modifier mes informations</Button>
          </>}
          {audience === 'agent' && !forgotPassword && !pendingRegistrationEmail && (mode === 'login' || registrationStep === 2) && <>
            <div className="auth-divider"><span>ou continuer avec</span></div>
            {googleClientId
              ? mode === 'register' && (!form.firstName.trim() || !form.lastName.trim() || form.phone.trim().length < 7 || form.city.trim().length < 2 || !form.consent)
                ? <>
                  <Button type="button" variant="secondary" disabled aria-describedby="google-signin-disabled-help" className="google-signin-placeholder">Acceptez les conditions pour continuer avec Google</Button>
                  <p id="google-signin-disabled-help" className="google-signin-help">Renseignez vos coordonnées et acceptez les conditions pour activer Google.</p>
                </>
                : <GoogleSignInButton clientId={googleClientId} mode={mode} onCredential={(credential) => void submitGoogleCredential(credential)} onError={setError} />
              : <Button type="button" variant="secondary" disabled className="google-signin-placeholder">Connexion Google indisponible</Button>}
          </>}
          {audience === 'agent' && !forgotPassword && !pendingRegistrationEmail && <p className="auth-mode-switch">
            {mode === 'login' ? 'Pas encore de compte ? ' : 'Déjà un compte ? '}
            <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setForgotPassword(false); setRegistrationStep(1); setError(''); setMessage('') }}>
              {mode === 'login' ? 'S’inscrire' : 'Se connecter'}
            </button>
          </p>}
          <p className="auth-security"><ShieldCheck size={18} /> {audience === 'admin' ? 'Les comptes administrateurs sont créés par la plateforme.' : 'Connexion sécurisée à vos informations professionnelles.'}</p>
          <nav className="auth-legal-links" aria-label="Informations légales">
            <a href="/politique-de-confidentialite" target="_blank" rel="noreferrer">Confidentialité</a>
            <a href="/conditions-generales-utilisation" target="_blank" rel="noreferrer">Conditions générales</a>
          </nav>
        </div>
      </section>
    </main>
  )
}
