import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  FileCheck2,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { sendPasswordReset, signInWithEmail } from '../services/authService'
import { configurationDiagnostic, configured, getRememberSessionPreference } from '../services/supabase'

export default function Login() {
  const { authError, user, isActive, signOut } = useAuth()
  const { logoUrl } = useCompany()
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

  const landingLogo = logoUrl || '/brand/brilla-logo.jpg'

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
    <div className="flex min-h-screen bg-[#0A2E57]">
      {/* Left Brand Showcase Panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-white/10 bg-[#0A2E57] p-12 text-white lg:flex">
        {/* Subtle architectural accent lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#AF6F1F]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-white/5 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#AF6F1F]/40 bg-[#AF6F1F]/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#f7ebd8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#cb8c37]" />
            BrillaAgency Internal Portal
          </span>
        </div>

        {/* Centerpiece Landing Logo Card */}
        <div className="relative z-10 my-auto flex flex-col items-start gap-7">
          <div className="rounded-2xl border-2 border-[#AF6F1F]/35 bg-white p-6 shadow-2xl">
            <img
              src={landingLogo}
              alt="BrillaAgency — Rooms & Hostels"
              className="h-44 w-44 object-contain sm:h-48 sm:w-48"
            />
          </div>

          <div className="max-w-md space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Real Estate Financial & Transaction Control
            </h1>
            <p className="text-sm leading-relaxed text-slate-200/85">
              Unified workspace for BrillaAgency rooms, hostels, property sales, client payment
              ledgers, automated receipt numbering, and financial reporting.
            </p>
          </div>

          <div className="grid w-full max-w-md grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-white/10 bg-white/5 p-3.5">
              <Building2 className="h-4 w-4 text-[#cb8c37]" />
              <p className="mt-2 text-xs font-semibold text-white">Portfolio & Rentals</p>
              <p className="mt-0.5 text-[11px] text-slate-300/80">
                Track rooms, hostels, leases & sales
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/5 p-3.5">
              <FileCheck2 className="h-4 w-4 text-[#cb8c37]" />
              <p className="mt-2 text-xs font-semibold text-white">Verified Receipts</p>
              <p className="mt-0.5 text-[11px] text-slate-300/80">
                Watermarked PDFs & sequential IDs
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-300/70">
          Authorised BrillaAgency staff only • Public registration is disabled.
        </p>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-1 flex-col items-center justify-center bg-[#f6f8fb] px-5 py-10">
        {/* Mobile Logo Showcase */}
        <div className="mb-6 flex flex-col items-center lg:hidden">
          <div className="rounded-xl border border-[#dce6f2] bg-white p-3.5 shadow-sm">
            <img
              src={landingLogo}
              alt="BrillaAgency — Rooms & Hostels"
              className="h-28 w-28 object-contain"
            />
          </div>
        </div>

        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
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
              <div className="mb-6 border-b border-slate-100 pb-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#AF6F1F]">
                  BrillaAgency Workspace
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#0A2E57]">Staff Sign In</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Sign in with your assigned BrillaAgency staff credentials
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
                  <label className="mb-1.5 block text-xs font-semibold text-[#0A2E57]">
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
                      placeholder="brillaagency@gmail.com"
                      className="w-full rounded-md border border-slate-300 py-2.5 pl-9 pr-3 text-slate-900 focus:border-[#0A2E57] focus:outline-none focus:ring-1 focus:ring-[#0A2E57]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0A2E57]">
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
                      className="w-full rounded-md border border-slate-300 py-2.5 pl-9 pr-10 text-slate-900 focus:border-[#0A2E57] focus:outline-none focus:ring-1 focus:ring-[#0A2E57]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:text-[#0A2E57]"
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
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#0A2E57] focus:ring-[#0A2E57]"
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
                    className="text-xs font-semibold text-[#8f5815] hover:text-[#AF6F1F] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0A2E57] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0D3A6E] disabled:opacity-60"
                >
                  {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  Sign In to Dashboard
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
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0A2E57]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>

              <h2 className="text-xl font-bold text-[#0A2E57]">Reset Password</h2>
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
                    <label className="mb-1.5 block text-xs font-semibold text-[#0A2E57]">
                      Staff Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="brillaagency@gmail.com"
                      className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-slate-900 focus:border-[#0A2E57] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0A2E57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D3A6E] disabled:opacity-60"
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
