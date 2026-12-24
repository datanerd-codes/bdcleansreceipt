import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Edit3,
  KeyRound,
  LoaderCircle,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react'
import Badge from '../components/common/Badge'
import LoadingState from '../components/common/LoadingState'
import Modal from '../components/common/Modal'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import {
  createStaffAccount,
  inviteStaff,
  listActivityLogs,
  listStaffInvitations,
  listStaffProfiles,
  resendStaffInvite,
  resetStaffAccess,
  setStaffStatus,
  updateStaffMember,
} from '../services/staffService'
import { formatDate, formatDateTime } from '../utils/date'

export default function Staff() {
  const { profile: currentUser } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState('roster')
  const [staff, setStaff] = useState([])
  const [invitations, setInvitations] = useState([])
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)

  const [addMode, setAddMode] = useState('create')
  const [addOpen, setAddOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [addForm, setAddForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role: 'STAFF',
    password: '',
    can_record_payments: true,
    can_view_reports: false,
    can_manage_properties: false,
  })

  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    role: 'STAFF',
    can_record_payments: true,
    can_view_reports: false,
    can_manage_properties: false,
  })

  const [resetOpen, setResetOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [tempPassword, setTempPassword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [staffRes, invRes, logRes] = await Promise.all([
        listStaffProfiles(),
        listStaffInvitations(),
        listActivityLogs(150),
      ])
      setStaff(staffRes)
      setInvitations(invRes)
      setLogs(logRes)
    } catch (err) {
      toast.error(err.message || 'Could not load staff data.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const handleAddSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const permissions = {
      can_record_payments: addForm.can_record_payments,
      can_view_reports: addForm.role === 'ADMIN' ? true : addForm.can_view_reports,
      can_manage_properties: addForm.role === 'ADMIN' ? true : addForm.can_manage_properties,
    }
    try {
      if (addMode === 'create') {
        await createStaffAccount({
          full_name: addForm.full_name,
          email: addForm.email,
          phone: addForm.phone,
          role: addForm.role,
          password: addForm.password,
          permissions,
        })
        toast.success(`Created active ${addForm.role} account for ${addForm.full_name}.`)
      } else {
        await inviteStaff({
          full_name: addForm.full_name,
          email: addForm.email,
          phone: addForm.phone,
          role: addForm.role,
          permissions,
        })
        toast.success(`Invitation email sent to ${addForm.email}.`)
      }
      setAddOpen(false)
      setAddForm({
        full_name: '',
        email: '',
        phone: '',
        role: 'STAFF',
        password: '',
        can_record_payments: true,
        can_view_reports: false,
        can_manage_properties: false,
      })
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not provision staff account.')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (member) => {
    setEditing(member)
    setEditForm({
      full_name: member.full_name || '',
      phone: member.phone || '',
      role: member.role,
      can_record_payments: member.permissions?.can_record_payments ?? true,
      can_view_reports: member.permissions?.can_view_reports ?? member.role !== 'STAFF',
      can_manage_properties: member.permissions?.can_manage_properties ?? member.role !== 'STAFF',
    })
    setEditOpen(true)
  }

  const handleEditSave = async (e) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      await updateStaffMember(editing.id, {
        full_name: editForm.full_name,
        phone: editForm.phone,
        role: editForm.role,
        permissions: {
          can_record_payments: editForm.can_record_payments,
          can_view_reports: editForm.can_view_reports,
          can_manage_properties: editForm.can_manage_properties,
        },
      })
      toast.success('Staff member updated.')
      setEditOpen(false)
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not update staff member.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (member) => {
    const next = member.status === 'active' ? 'inactive' : 'active'
    if (
      !window.confirm(
        `${next === 'inactive' ? 'Deactivate' : 'Activate'} ${member.full_name}'s BrillaAgency access?`
      )
    ) {
      return
    }
    try {
      await setStaffStatus(member.id, next)
      toast.success(`Staff account ${next === 'active' ? 'activated' : 'deactivated'}.`)
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not update staff status.')
    }
  }

  const handleResetAccess = async (e) => {
    e.preventDefault()
    if (!resetTarget) return
    setSaving(true)
    try {
      const res = await resetStaffAccess(resetTarget.id, tempPassword.trim())
      toast.success(
        res.mode === 'password_updated'
          ? `Password updated for ${resetTarget.full_name}.`
          : `Recovery link sent to ${resetTarget.email}.`
      )
      setResetOpen(false)
      setTempPassword('')
    } catch (err) {
      toast.error(err.message || 'Could not reset access.')
    } finally {
      setSaving(false)
    }
  }

  const handleResendInvite = async (member) => {
    try {
      await resendStaffInvite(member.id)
      toast.success(`Invitation resent to ${member.email}.`)
    } catch (err) {
      toast.error(err.message || 'Could not resend invitation.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff & Access Control</h1>
          <p className="text-xs text-slate-500">
            Manage BrillaAgency personnel, roles, permissions, and immutable audit logs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAddMode('invite')
              setAddOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Mail className="h-3.5 w-3.5" />
            Invite by Email
          </button>
          <button
            type="button"
            onClick={() => {
              setAddMode('create')
              setAddOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Create Staff Account
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        {[
          { id: 'roster', label: `Staff Roster (${staff.length})`, icon: UserCheck },
          { id: 'invites', label: `Invitations (${invitations.length})`, icon: Mail },
          { id: 'activity', label: 'Staff Activity Log', icon: Activity },
        ].map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <LoadingState label="Loading staff directory..." />
      ) : tab === 'roster' ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((m) => {
                  const isSelf = m.id === currentUser?.id
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {m.full_name} {isSelf && <span className="text-[11px] text-slate-400">(You)</span>}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{m.email}</p>
                        {m.phone && <p className="text-[11px] text-slate-500">{m.phone}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                          <Shield className="h-3 w-3 text-amber-600" />
                          {m.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge value={m.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDate(m.joined_at || m.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Edit details & permissions"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(m)
                              setTempPassword('')
                              setResetOpen(true)
                            }}
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Reset access"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          {m.status === 'invited' && (
                            <button
                              type="button"
                              onClick={() => handleResendInvite(m)}
                              className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                              title="Resend invitation email"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!isSelf && m.role !== 'OWNER' && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(m)}
                              className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                                m.status === 'active'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {m.status === 'active' ? (
                                <span className="inline-flex items-center gap-1">
                                  <UserX className="h-3 w-3" />
                                  Deactivate
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <UserCheck className="h-3 w-3" />
                                  Activate
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'invites' ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Invitee</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Invited By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invitations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No staff invitations recorded.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{inv.full_name || inv.email}</p>
                      <p className="text-[11px] text-slate-500">{inv.email}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{inv.role}</td>
                    <td className="px-4 py-3 text-slate-600">{inv.inviter?.full_name || 'Owner'}</td>
                    <td className="px-4 py-3">
                      <Badge value={inv.invitation_status} />
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(inv.expires_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-slate-900">{log.user_name || 'System'}</span>{' '}
                    <span className="text-[10px] text-slate-400">({log.user_role})</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-700">{log.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Invite Staff Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={addMode === 'create' ? 'Create Staff Account' : 'Invite Staff via Email'}
        subtitle="Role permissions are enforced directly by Supabase Row Level Security"
        size="md"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={addForm.full_name}
                onChange={(e) => setAddForm({ ...addForm, full_name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address *</label>
              <input
                type="email"
                required
                value={addForm.email}
                onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={addForm.phone}
                onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Role *</label>
              <select
                value={addForm.role}
                onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="ADMIN">ADMIN (Operations Manager)</option>
                <option value="STAFF">STAFF (Sales / Field Officer)</option>
              </select>
            </div>
            {addMode === 'create' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Initial Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  placeholder="Min 8 characters"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            )}
          </div>

          {addForm.role === 'STAFF' && (
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">Staff Permissions</p>
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={addForm.can_record_payments}
                  onChange={(e) => setAddForm({ ...addForm, can_record_payments: e.target.checked })}
                />
                Allow recording payments & issuing receipts
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={addForm.can_view_reports}
                  onChange={(e) => setAddForm({ ...addForm, can_view_reports: e.target.checked })}
                />
                Allow viewing financial & transaction reports
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              {addMode === 'create' ? 'Create Account' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit Staff — ${editing?.full_name || ''}`}
        size="md"
      >
        <form onSubmit={handleEditSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            {editing?.role !== 'OWNER' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="STAFF">STAFF</option>
                </select>
              </div>
            )}
          </div>

          {editing?.role !== 'OWNER' && (
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">Permissions</p>
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={editForm.can_record_payments}
                  onChange={(e) => setEditForm({ ...editForm, can_record_payments: e.target.checked })}
                />
                Allow recording payments & issuing receipts
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={editForm.can_view_reports}
                  onChange={(e) => setEditForm({ ...editForm, can_view_reports: e.target.checked })}
                />
                Allow viewing reports & analytics
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Access Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={`Reset Access — ${resetTarget?.full_name || ''}`}
        subtitle="Set a new temporary password directly, or leave blank to email a recovery link"
        size="sm"
      >
        <form onSubmit={handleResetAccess} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Temporary Password (Optional)
            </label>
            <input
              type="password"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Leave blank to send password reset email"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {tempPassword.trim() ? 'Set New Password' : 'Send Recovery Email'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
