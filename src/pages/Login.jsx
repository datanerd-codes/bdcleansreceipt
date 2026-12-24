import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react'
import BrandLogo from '../components/common/BrandLogo'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { sendPasswordReset, signInWithEmail } from '../services/authService'
import { configurationDiagnostic, configured, getRememberSessionPreference } from '../services/supabase'

export default function Login() {
  const { authError, user, isActive, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(getRememberSessionPreference())
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [resetSent, setResetSent] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    if (!configured) {
      setErrorMsg(configurationDiagnostic)
      return
    }
    setSubmitting(true)
    try {
      await signInWithEmail({ email, password, remember })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setErrorMsg(err.message || 'Invalid email or password.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReset = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    if (!email.trim()) {
      setErrorMsg('Enter your registered BrillaAgency email address.')
      return
    }
    setSubmitting(true)
    try {
      await sendPasswordReset(email)
      setResetSent(true)
      toast.success('Password recovery instructions sent to your email.')
    } catch (err) {
      setErrorMsg(err.message || 'Could not send reset email.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-950">
      {/* Left Brand Panel */}
      <div className="hidden w-1/2 flex-col justify-between border-r border-slate-800 bg-slate-950 p-12 text-white lg:flex">
        <BrandLogo size="lg" dark />

        <div className="max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
            Internal Real Estate Operations
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            BrillaAgency Financial & Transaction Management
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Centralised control for property portfolios, client transactions, verified payment
            ledgers, automated receipt numbering, and executive financial reporting.
          </p>
        </div>

        <p className="text-xs text-slate-500">
          Authorised BrillaAgency personnel only. Public registration is disabled.
        </p>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 px-5 py-10">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="mb-6 lg:hidden">
            <BrandLogo size="md" />
          </div>

          {!configured && (
            <div className="mb-5 flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{configurationDiagnostic}</span>
            </div>
          )}

          {user && !isActive && authError && (
            <div className="mb-5 space-y-2 rounded-md border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <p className="font-medium">{authError}</p>
              <button
                type="button"
                onClick={() => signOut()}
                className="font-semibold underline hover:text-rose-700"
              >
                Sign out and try a different account
              </button>
            </div>
          )}

          {mode === 'login' ? (
            <>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">Staff Sign In</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Access the BrillaAgency Real Estate Management System
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@brillaagency.com"
                      className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-10 text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    Remember session
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('')
                      setResetSent(false)
                      setMode('forgot')
                    }}
                    className="text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  Sign In
                </button>
              </form>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('')
                  setMode('login')
                }}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>

              <h2 className="text-xl font-bold text-slate-900">Reset Password</h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter your BrillaAgency email to receive a password recovery link.
              </p>

              {errorMsg && (
                <div className="mt-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {errorMsg}
                </div>
              )}

              {resetSent ? (
                <div className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  If an account matches <strong>{email}</strong>, a recovery email has been sent.
                  Check your inbox and follow the link to set a new password.
                </div>
              ) : (
                <form onSubmit={handleReset} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Staff Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@brillaagency.com"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    Send Recovery Link
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
