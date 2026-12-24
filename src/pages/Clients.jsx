import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, Edit3, Eye, LoaderCircle, Plus, Search, UserPlus, Users } from 'lucide-react'
import Badge from '../components/common/Badge'
import EmptyState from '../components/common/EmptyState'
import LoadingState from '../components/common/LoadingState'
import Modal from '../components/common/Modal'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import {
  archiveClient,
  createClient,
  getClientProfileBundle,
  listClients,
  updateClient,
} from '../services/clientService'
import { ID_TYPES } from '../utils/constants'
import { formatCurrency } from '../utils/currency'
import { formatDate } from '../utils/date'

const EMPTY_CLIENT = {
  full_name: '',
  phone: '',
  email: '',
  address: '',
  identification_type: '',
  identification_number: '',
  notes: '',
}

export default function Clients() {
  const { isAdminOrOwner, profile } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const currency = company.currency || 'GHS'

  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [idFilter, setIdFilter] = useState('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_CLIENT)
  const [saving, setSaving] = useState(false)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [bundle, setBundle] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listClients()
      setClients(data)
    } catch (err) {
      toast.error(err.message || 'Could not load clients.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return clients.filter((c) => {
      if (idFilter !== 'all' && (c.identification_type || 'none') !== idFilter) return false
      if (!q) return true
      return (
        c.full_name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
      )
    })
  }, [clients, search, idFilter])

  const openNew = () => {
    setEditing(null)
    setForm(EMPTY_CLIENT)
    setFormOpen(true)
  }

  const openEdit = (client) => {
    setEditing(client)
    setForm({
      full_name: client.full_name || '',
      phone: client.phone || '',
      email: client.email || '',
      address: client.address || '',
      identification_type: client.identification_type || '',
      identification_number: client.identification_number || '',
      notes: client.notes || '',
    })
    setFormOpen(true)
  }

  const openProfile = async (client) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setBundle(null)
    try {
      const res = await getClientProfileBundle(client.id)
      setBundle(res)
    } catch (err) {
      toast.error(err.message || 'Could not load client profile.')
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.full_name.trim() || !form.phone.trim()) {
      toast.error('Full name and phone number are required.')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await updateClient(editing.id, form)
        toast.success('Client information updated.')
      } else {
        await createClient(form)
        toast.success('Client registered successfully.')
      }
      setFormOpen(false)
      await load()
    } catch (err) {
      toast.error(err.message || 'Failed to save client.')
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async (client) => {
    if (!window.confirm(`Archive client "${client.full_name}"? Their transaction history will remain intact.`)) {
      return
    }
    try {
      await archiveClient(client.id, client.full_name)
      toast.success('Client archived.')
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not archive client.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Client Directory</h1>
          <p className="text-xs text-slate-500">
            Manage property buyers, tenants, investors, and transaction histories
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Register Client
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, or address..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <select
          value={idFilter}
          onChange={(e) => setIdFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All ID Types</option>
          {ID_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
          <option value="none">No ID Recorded</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading clients..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clients found"
          description="Register your first BrillaAgency client or adjust your search filter."
          action={
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <UserPlus className="h-4 w-4" />
              Register Client
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Client Name</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Residential Address</th>
                  <th className="px-4 py-3">Identification</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((client) => {
                  const canEdit = isAdminOrOwner || client.created_by === profile?.id
                  return (
                    <tr key={client.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{client.full_name}</p>
                        {client.creator?.full_name && (
                          <p className="text-[11px] text-slate-400">Added by {client.creator.full_name}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-slate-800">{client.phone}</p>
                        {client.email && <p className="text-[11px] text-slate-500">{client.email}</p>}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-slate-600">
                        {client.address || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {client.identification_type ? (
                          <span>
                            {client.identification_type}
                            {client.identification_number ? ` (${client.identification_number})` : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(client.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openProfile(client)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(client)}
                              className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                              title="Edit client"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdminOrOwner && (
                            <button
                              type="button"
                              onClick={() => handleArchive(client)}
                              className="rounded border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              title="Archive client"
                            >
                              <Archive className="h-3.5 w-3.5" />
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
      )}

      {/* Register / Edit Client Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Client Record' : 'Register New Client'}
        subtitle="Duplicate phone numbers and emails are automatically blocked"
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Kwame Mensah"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone Number *</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+233 24 000 0000"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="client@example.com"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Residential Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="East Legon, Accra"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Identification Type</label>
              <select
                value={form.identification_type}
                onChange={(e) => setForm({ ...form, identification_type: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Select ID type (optional)</option>
                {ID_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Identification Number (Optional)
              </label>
              <input
                type="text"
                value={form.identification_number}
                onChange={(e) => setForm({ ...form, identification_number: e.target.value })}
                placeholder="GHA-000000000-0"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Additional Notes</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Preferences, referral source, or verification notes..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {editing ? 'Save Changes' : 'Register Client'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Client Profile & History Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={bundle?.client?.full_name || 'Client Profile'}
        subtitle={
          bundle?.client
            ? `${bundle.client.phone}${bundle.client.email ? ` • ${bundle.client.email}` : ''}`
            : ''
        }
        size="xl"
      >
        {detailLoading ? (
          <LoadingState label="Loading client financial history..." />
        ) : bundle ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Address</p>
                <p className="mt-0.5 font-medium text-slate-900">{bundle.client.address || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">Identification</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {bundle.client.identification_type
                    ? `${bundle.client.identification_type} ${bundle.client.identification_number || ''}`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Agreed</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">
                  {formatCurrency(
                    bundle.transactions.reduce((s, t) => s + Number(t.total_amount || 0), 0),
                    currency
                  )}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Outstanding Balance</p>
                <p className="mt-0.5 font-mono font-bold text-amber-700">
                  {formatCurrency(
                    bundle.transactions.reduce((s, t) => s + Number(t.outstanding_balance || 0), 0),
                    currency
                  )}
                </p>
              </div>
            </div>

            {/* Transactions */}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Transactions ({bundle.transactions.length})
              </h3>
              {bundle.transactions.length === 0 ? (
                <p className="text-xs text-slate-400">No transactions recorded for this client.</p>
              ) : (
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Reference</th>
                        <th className="px-3 py-2">Property / Type</th>
                        <th className="px-3 py-2 text-right">Agreed</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Balance</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bundle.transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-3 py-2 font-mono font-medium">{t.transaction_reference}</td>
                          <td className="px-3 py-2">
                            {t.property?.title || t.transaction_type}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">{formatCurrency(t.total_amount, currency)}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700">
                            {formatCurrency(t.amount_paid, currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-amber-700">
                            {formatCurrency(t.outstanding_balance, currency)}
                          </td>
                          <td className="px-3 py-2">
                            <Badge value={t.payment_status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Payment History & Receipts */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Payment History ({bundle.payments.length})
                </h3>
                {bundle.payments.length === 0 ? (
                  <p className="text-xs text-slate-400">No payments recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded border border-slate-200">
                    {bundle.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-mono font-medium text-slate-900">{p.payment_reference}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.payment_method} • {formatDate(p.payment_date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge value={p.status} />
                          <span className="font-mono font-semibold">{formatCurrency(p.amount, currency)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Issued Receipts ({bundle.receipts.length})
                </h3>
                {bundle.receipts.length === 0 ? (
                  <p className="text-xs text-slate-400">No receipts issued.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded border border-slate-200">
                    {bundle.receipts.map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-mono font-medium text-slate-900">{r.receipt_number}</p>
                          <p className="text-[11px] text-slate-500">{formatDate(r.issued_at)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge value={r.receipt_status} />
                          <span className="font-mono font-semibold">{formatCurrency(r.amount, currency)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
