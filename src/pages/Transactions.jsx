import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  CreditCard,
  Edit3,
  Eye,
  FileText,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import Badge from '../components/common/Badge'
import EmptyState from '../components/common/EmptyState'
import LoadingState from '../components/common/LoadingState'
import Modal from '../components/common/Modal'
import ReceiptPreviewModal from '../components/receipts/ReceiptPreviewModal'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { listClients } from '../services/clientService'
import { listProperties } from '../services/propertyService'
import { normalizeReceiptRow } from '../services/receiptService'
import { listStaffProfiles } from '../services/staffService'
import {
  createTransactionWithDeposit,
  getTransactionDetail,
  listTransactions,
  softDeleteTransaction,
  updateTransaction,
} from '../services/transactionService'
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from '../utils/constants'
import { formatCurrency } from '../utils/currency'
import { formatDate, toInputDate } from '../utils/date'

export default function Transactions() {
  const { isOwner, isAdminOrOwner, canRecordPayment, profile } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const currency = company.currency || 'GHS'

  const [transactions, setTransactions] = useState([])
  const [clients, setClients] = useState([])
  const [properties, setProperties] = useState([])
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [payStatusFilter, setPayStatusFilter] = useState('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    client_id: '',
    property_id: '',
    transaction_type: 'Property Sale',
    total_amount: '',
    initial_deposit: '0',
    payment_method: 'Bank Transfer',
    transaction_date: toInputDate(),
    due_date: '',
    assigned_to: '',
    notes: '',
    issue_receipt: true,
  })

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState(null)

  const [editOpen, setEditOpen] = useState(false)
  const [editingTxn, setEditingTxn] = useState(null)
  const [editForm, setEditForm] = useState({
    transaction_type: '',
    property_id: '',
    total_amount: '',
    transaction_status: '',
    assigned_to: '',
    transaction_date: '',
    due_date: '',
    notes: '',
  })

  const [previewReceipt, setPreviewReceipt] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [txnData, clientData, propData, staffData] = await Promise.all([
        listTransactions(),
        listClients(),
        listProperties(),
        listStaffProfiles(),
      ])
      setTransactions(txnData)
      setClients(clientData)
      setProperties(propData)
      setStaff(staffData.filter((s) => s.status === 'active'))
    } catch (err) {
      toast.error(err.message || 'Could not load transactions.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const propId = searchParams.get('propertyId')
    if (propId) {
      const prop = properties.find((p) => p.id === propId)
      setForm((prev) => ({
        ...prev,
        property_id: propId,
        total_amount: prop?.price ? String(prop.price) : prev.total_amount,
        assigned_to: profile?.id || '',
      }))
      setCreateOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, properties, profile, setSearchParams])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.transaction_type !== typeFilter) return false
      if (payStatusFilter !== 'all' && t.payment_status !== payStatusFilter) return false
      if (!q) return true
      return (
        t.transaction_reference.toLowerCase().includes(q) ||
        (t.client?.full_name || '').toLowerCase().includes(q) ||
        (t.property?.title || '').toLowerCase().includes(q) ||
        (t.property?.property_reference || '').toLowerCase().includes(q)
      )
    })
  }, [transactions, search, typeFilter, payStatusFilter])

  const openCreate = () => {
    setForm({
      client_id: '',
      property_id: '',
      transaction_type: 'Property Sale',
      total_amount: '',
      initial_deposit: '0',
      payment_method: 'Bank Transfer',
      transaction_date: toInputDate(),
      due_date: '',
      assigned_to: profile?.id || '',
      notes: '',
      issue_receipt: true,
    })
    setCreateOpen(true)
  }

  const handlePropertySelect = (propId) => {
    const selected = properties.find((p) => p.id === propId)
    setForm((prev) => ({
      ...prev,
      property_id: propId,
      total_amount: selected && !prev.total_amount ? String(selected.price) : prev.total_amount,
    }))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    const total = Number(form.total_amount)
    const deposit = Number(form.initial_deposit || 0)
    if (!form.client_id) {
      toast.error('Please select a client.')
      return
    }
    if (!Number.isFinite(total) || total <= 0) {
      toast.error('Total agreed amount must be greater than zero.')
      return
    }
    if (deposit < 0 || deposit > total) {
      toast.error('Initial deposit cannot exceed the total agreed amount.')
      return
    }
    setSaving(true)
    try {
      const res = await createTransactionWithDeposit(form)
      setCreateOpen(false)
      toast.success(`Transaction ${res?.transaction?.transaction_reference || ''} created.`)
      await load()
      if (res?.receipt) {
        const fullDetail = await getTransactionDetail(res.transaction.id)
        const rec = fullDetail.receipts?.[0]
        if (rec) {
          setPreviewReceipt(
            normalizeReceiptRow({
              ...rec,
              client: fullDetail.transaction.client,
              transaction: fullDetail.transaction,
              payment: fullDetail.payments?.[0],
            })
          )
        }
      }
    } catch (err) {
      toast.error(err.message || 'Could not create transaction.')
    } finally {
      setSaving(false)
    }
  }

  const openDetail = async (txn) => {
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const res = await getTransactionDetail(txn.id)
      setDetail(res)
    } catch (err) {
      toast.error(err.message || 'Could not load transaction details.')
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const openEdit = (txn) => {
    setEditingTxn(txn)
    setEditForm({
      transaction_type: txn.transaction_type,
      property_id: txn.property_id || '',
      total_amount: String(txn.total_amount),
      transaction_status: txn.transaction_status,
      assigned_to: txn.assigned_to || '',
      transaction_date: txn.transaction_date || toInputDate(),
      due_date: txn.due_date || '',
      notes: txn.notes || '',
    })
    setEditOpen(true)
  }

  const handleEditSave = async (e) => {
    e.preventDefault()
    if (!editingTxn) return
    setSaving(true)
    try {
      await updateTransaction(editingTxn.id, editForm)
      toast.success('Transaction updated.')
      setEditOpen(false)
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not update transaction.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (txn) => {
    const reason = window.prompt(
      `Enter an audit reason to archive transaction ${txn.transaction_reference}:`
    )
    if (!reason) return
    try {
      await softDeleteTransaction(txn.id, reason)
      toast.success('Transaction archived in audit trail.')
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not archive transaction.')
    }
  }

  const calculatedDepositPreview = Math.max(
    0,
    Number(form.total_amount || 0) - Number(form.initial_deposit || 0)
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Real Estate Transactions</h1>
          <p className="text-xs text-slate-500">
            Track property sales, rentals, leases, land deals, and calculated balances
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New Transaction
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
            placeholder="Search by reference, client, or property..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Deal Types</option>
          {TRANSACTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={payStatusFilter}
          onChange={(e) => setPayStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Payment Statuses</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading transactions..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No transactions found"
          description="Create a real estate transaction linking a client and property to begin tracking payments."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              New Transaction
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Client & Property</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Agreed</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-900">{t.transaction_reference}</p>
                      <p className="text-[11px] text-slate-500">{formatDate(t.transaction_date)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{t.client?.full_name || '—'}</p>
                      <p className="text-[11px] text-slate-500">
                        {t.property ? `${t.property.property_reference} • ${t.property.title}` : 'No property linked'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{t.transaction_type}</td>
                    <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-slate-900">
                      {formatCurrency(t.total_amount, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-emerald-700">
                      {formatCurrency(t.amount_paid, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-amber-700">
                      {formatCurrency(t.outstanding_balance, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <Badge value={t.payment_status} />
                        <Badge value={t.transaction_status} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(t)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                        {isAdminOrOwner && (
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                            title="Edit transaction"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            title="Archive transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Transaction Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Real Estate Transaction"
        subtitle="Outstanding balance is calculated automatically from verified payment records"
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Client *</label>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="">Select registered client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Property (Optional)</label>
              <select
                value={form.property_id}
                onChange={(e) => handlePropertySelect(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="">No specific property</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.property_reference} — {p.title} ({p.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction Type *</label>
              <select
                value={form.transaction_type}
                onChange={(e) => setForm({ ...form, transaction_type: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {TRANSACTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Total Agreed Amount ({currency}) *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={form.total_amount}
                onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                placeholder="0.00"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Initial Deposit Received ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!canRecordPayment}
                value={form.initial_deposit}
                onChange={(e) => setForm({ ...form, initial_deposit: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900 disabled:bg-slate-100"
              />
              {!canRecordPayment && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Your account can create unpaid deals; an authorised staff member records payments.
                </p>
              )}
            </div>

            {Number(form.initial_deposit || 0) > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Deposit Payment Method
                </label>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction Date *</label>
              <input
                type="date"
                required
                value={form.transaction_date}
                onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Balance Due Date (Optional)
              </label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>

            {isAdminOrOwner && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Assigned Staff</label>
                <select
                  value={form.assigned_to}
                  onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Additional Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Payment schedule terms or property deal notes..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
            <div>
              <span className="text-slate-500">Calculated Initial Outstanding Balance: </span>
              <span className="font-mono font-bold text-slate-900">
                {formatCurrency(calculatedDepositPreview, currency)}
              </span>
            </div>
            {Number(form.initial_deposit || 0) > 0 && (
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.issue_receipt}
                  onChange={(e) => setForm({ ...form, issue_receipt: e.target.checked })}
                  className="rounded border-slate-300 text-slate-900"
                />
                Generate official receipt for deposit immediately
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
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
              Create Transaction
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Transaction Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${editingTxn?.transaction_reference || 'Transaction'}`}
        subtitle="Paid totals cannot be altered directly; use Payments to record or reverse funds"
        size="md"
      >
        <form onSubmit={handleEditSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction Type</label>
              <select
                value={editForm.transaction_type}
                onChange={(e) => setEditForm({ ...editForm, transaction_type: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {TRANSACTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction Status</label>
              <select
                value={editForm.transaction_status}
                onChange={(e) => setEditForm({ ...editForm, transaction_status: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {TRANSACTION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Total Agreed ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min={editingTxn?.amount_paid || 0.01}
                required
                value={editForm.total_amount}
                onChange={(e) => setEditForm({ ...editForm, total_amount: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Assigned Staff</label>
              <select
                value={editForm.assigned_to}
                onChange={(e) => setEditForm({ ...editForm, assigned_to: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction Date</label>
              <input
                type="date"
                value={editForm.transaction_date}
                onChange={(e) => setEditForm({ ...editForm, transaction_date: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Due Date</label>
              <input
                type="date"
                value={editForm.due_date}
                onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
              <textarea
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>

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
              Update Transaction
            </button>
          </div>
        </form>
      </Modal>

      {/* Transaction Detail Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail?.transaction?.transaction_reference || 'Transaction Details'}
        subtitle={
          detail?.transaction
            ? `${detail.transaction.client?.full_name} • ${detail.transaction.transaction_type}`
            : ''
        }
        size="xl"
      >
        {detailLoading ? (
          <LoadingState label="Loading transaction ledger..." />
        ) : detail ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Total Agreed</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                  {formatCurrency(detail.transaction.total_amount, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Paid</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
                  {formatCurrency(detail.transaction.amount_paid, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Outstanding Balance</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-amber-700">
                  {formatCurrency(detail.transaction.outstanding_balance, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  <Badge value={detail.transaction.payment_status} />
                  <Badge value={detail.transaction.transaction_status} />
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <CreditCard className="h-3.5 w-3.5" />
                Payment Ledger ({detail.payments.length})
              </h3>
              {detail.payments.length === 0 ? (
                <p className="text-xs text-slate-400">No payments recorded for this transaction yet.</p>
              ) : (
                <div className="overflow-x-auto rounded border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Payment Ref</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Method</th>
                        <th className="px-3 py-2">Recorded By</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-mono">{p.payment_reference}</td>
                          <td className="px-3 py-2">{formatDate(p.payment_date)}</td>
                          <td className="px-3 py-2">{p.payment_method}</td>
                          <td className="px-3 py-2">{p.recorder?.full_name || '—'}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {formatCurrency(p.amount, currency)}
                          </td>
                          <td className="px-3 py-2">
                            <Badge value={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <FileText className="h-3.5 w-3.5" />
                Issued Receipts ({detail.receipts.length})
              </h3>
              {detail.receipts.length === 0 ? (
                <p className="text-xs text-slate-400">No receipts issued yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded border border-slate-200">
                  {detail.receipts.map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{r.receipt_number}</span>
                        <span className="ml-2 text-slate-500">{formatDate(r.issued_at)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge value={r.receipt_status} />
                        <span className="font-mono font-semibold">{formatCurrency(r.amount, currency)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewReceipt(
                              normalizeReceiptRow({
                                ...r,
                                client: detail.transaction.client,
                                transaction: detail.transaction,
                                payment: detail.payments.find((p) => p.id === r.payment_id),
                              })
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Preview
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ReceiptPreviewModal
        receipt={previewReceipt}
        open={Boolean(previewReceipt)}
        onClose={() => setPreviewReceipt(null)}
        onUpdated={(next) => setPreviewReceipt(next)}
      />
    </div>
  )
}
