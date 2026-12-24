import { useRef, useState } from 'react'
import { Camera, LoaderCircle, Lock, User } from 'lucide-react'
import Modal from '../common/Modal'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'
import { updateMyProfile, updatePassword, uploadMyAvatar } from '../../services/authService'

export default function ProfileModal({ open, onClose }) {
  const { user, profile, refreshProfile } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)

  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [phone, setPhone] = useState(profile?.phone || '')
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WebP, or SVG).')
      return
    }
    setUploading(true)
    try {
      const publicUrl = await uploadMyAvatar(user.id, file)
      setAvatarUrl(publicUrl)
      await updateMyProfile({
        full_name: fullName.trim() || profile?.full_name || 'Staff Member',
        phone,
        avatar_url: publicUrl,
      })
      await refreshProfile()
      toast.success('Profile photo updated.')
    } catch (err) {
      toast.error(err.message || 'Could not upload profile photo.')
    } finally {
      setUploading(false)
    }
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error('Full name is required.')
      return
    }
    setSaving(true)
    try {
      await updateMyProfile({
        full_name: fullName.trim(),
        phone,
        avatar_url: avatarUrl || null,
      })
      await refreshProfile()
      toast.success('Your profile details have been updated.')
      onClose?.()
    } catch (err) {
      toast.error(err.message || 'Failed to update profile.')
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.')
      return
    }
    setSavingPw(true)
    try {
      await updatePassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Password updated successfully.')
    } catch (err) {
      toast.error(err.message || 'Failed to update password.')
    } finally {
      setSavingPw(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="My Staff Profile"
      subtitle="Upload or change your profile picture and update your contact details"
      size="md"
    >
      <div className="space-y-6">
        <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white">
            {avatarUrl || profile?.avatar_url ? (
              <img
                src={avatarUrl || profile?.avatar_url}
                alt={profile?.full_name || 'Staff avatar'}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <User className="h-7 w-7" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{profile?.full_name}</p>
            <p className="truncate text-xs text-slate-500">
              {profile?.email} • <span className="font-medium text-slate-700">{profile?.role}</span>
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {uploading ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              {avatarUrl || profile?.avatar_url ? 'Change Profile Photo' : 'Upload Profile Photo'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+233 ..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              Save Profile
            </button>
          </div>
        </form>

        <form onSubmit={handlePasswordChange} className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Lock className="h-3.5 w-3.5" />
            Change Password
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPw || !newPassword}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {savingPw && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              Update Password
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
