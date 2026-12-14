import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import api from '../api/client'
import { Input } from '../components/ui/Input'
import './auth-brand.css'

export default function ResetPasswordPage({ email: initialEmail, token, onBackToLogin }: {
  email: string
  token: string
  onBackToLogin: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.delete('passwordResetEmail')
    url.searchParams.delete('passwordResetToken')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    if (password !== confirmation) {
      setError('Les mots de passe ne correspondent pas.')
      return
    }
    setLoading(true)
    try {
      setSuccess(await api.resetPassword(initialEmail, token, password))
      setPassword('')
      setConfirmation('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'La réinitialisation a échoué.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-shell auth-agent auth-activation">
      <section className="auth-visual" aria-hidden="true" />
      <section className="auth-panel">
        <div className="auth-card">
          <span className="auth-kicker">Récupération sécurisée</span>
          <h2>Nouveau mot de passe</h2>
          <p className="auth-intro">Choisissez un nouveau mot de passe pour votre compte.</p>
          {success ? (
            <>
              <p className="form-success" role="status">{success}</p>
              <button className="auth-submit" type="button" onClick={onBackToLogin}>Retour à la connexion</button>
            </>
          ) : (
            <form onSubmit={(event) => void submit(event)}>
              <Input name="email" type="email" label="Email professionnel" autoComplete="email" value={initialEmail} readOnly required />
              <Input name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
              <Input name="confirmation" label="Confirmer le mot de passe" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Réinitialisation...' : 'Enregistrer le nouveau mot de passe'}</button>
              <button className="auth-back-link" type="button" onClick={onBackToLogin}>Retour à la connexion</button>
            </form>
          )}
          <p className="auth-security"><ShieldCheck size={18} /> Ne partagez jamais votre lien de réinitialisation.</p>
        </div>
      </section>
    </main>
  )
}
