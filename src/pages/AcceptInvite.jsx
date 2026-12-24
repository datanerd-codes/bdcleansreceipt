import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import BrandLogo from '../components/common/BrandLogo'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { updatePassword } from '../services/authService'
import { acceptStaffInvite } from '../services/staffService'

export default function AcceptInvite() {
  const { user, profile, refreshProfile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)

  const handleComplete = async (e) => {
    e.preventDefault()
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      toast.error('Passwords do not match.')
      return
    }
    setSaving(true)
    try {
      await updatePassword(password)
      if (profile?.status === 'invited') {
        await acceptStaffInvite()
      }
      await refreshProfile()
      toast.success('Welcome to BrillaAgency! Your account is now active.')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      toast.error(err.message || 'Could not activate your account.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <BrandLogo />
        <div className="mt-6">
          <div className="inline-flex items-center gap-1.5 rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Staff Invitation
          </div>
          <h1 className="mt-3 text-xl font-bold text-slate-900">Activate Your BrillaAgency Account</h1>
          <p className="mt-1 text-xs text-slate-500">
            {user?.email
              ? `Set a secure password for ${user.email} to enter the workspace.`
              : 'Open this page from your invitation email link to activate your account.'}
          </p>
        </div>

        <form onSubmit={handleComplete} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Create Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Confirm Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat password"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving || !user}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            Activate & Continue
          </button>
        </form>
      </div>
    </div>
  )
}
