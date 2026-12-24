import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CreditCard, FileText, LoaderCircle, Plus, RotateCcw, Search } from 'lucide-react'
import Badge from '../components/common/Badge'
import EmptyState from '../components/common/EmptyState'
import LoadingState from '../components/common/LoadingState'
import Modal from '../components/common/Modal'
import ReceiptPreviewModal from '../components/receipts/ReceiptPreviewModal'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { listPayments, recordPayment, reversePayment } from '../services/paymentService'
import { generateReceiptForPayment, listReceipts } from '../services/receiptService'
import { listTransactions } from '../services/transactionService'
import { PAYMENT_METHODS } from '../utils/constants'
import { formatCurrency } from '../utils/currency'
import { formatDate, toInputDate } from '../utils/date'

export default function Payments() {
  const { isAdminOrOwner, canRecordPayment } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const currency = company.currency || 'GHS'

  const [payments, setPayments] = useState([])
  const [transactions, setTransactions] = useState([])
  const [receiptsMap, setReceiptsMap] = useState(new Map())
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    transaction_id: '',
    amount: '',
    payment_method: 'Bank Transfer',
    payment_date: toInputDate(),
    description: '',
    notes: '',
    generate_receipt: true,
  })

  const [previewReceipt, setPreviewReceipt] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [payData, txnData, recData] = await Promise.all([
        listPayments(),
        listTransactions(),
        listReceipts(),
      ])
      setPayments(payData)
      setTransactions(
        txnData.filter(
          (t) =>
            t.transaction_status !== 'Cancelled' &&
            Number(t.outstanding_balance || 0) > 0
        )
      )
      setReceiptsMap(new Map(recData.map((r) => [r.payment_id, r])))
    } catch (err) {
      toast.error(err.message || 'Could not load payment records.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (searchParams.get('new') === '1' && canRecordPayment) {
      setModalOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, canRecordPayment, setSearchParams])

  const selectedTxn = useMemo(
    () => transactions.find((t) => t.id === form.transaction_id) || null,
    [transactions, form.transaction_id]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return payments.filter((p) => {
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false
      if (dateFilter && p.payment_date !== dateFilter) return false
      if (!q) return true
      return (
        p.payment_reference.toLowerCase().includes(q) ||
        (p.transaction?.transaction_reference || '').toLowerCase().includes(q) ||
        (p.transaction?.client?.full_name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      )
    })
  }, [payments, search, methodFilter, dateFilter])

  const handleTransactionChange = (txnId) => {
    const txn = transactions.find((t) => t.id === txnId)
    setForm((prev) => ({
      ...prev,
      transaction_id: txnId,
      amount: txn ? String(txn.outstanding_balance) : '',
      description: txn
        ? `Payment for ${txn.transaction_type}${txn.property?.title ? ` — ${txn.property.title}` : ''}`
        : '',
    }))
  }

  const handleRecordPayment = async (e) => {
    e.preventDefault()
    if (!form.transaction_id) {
      toast.error('Select a transaction.')
      return
    }
    const amt = Number(form.amount)
    const maxAllowed = Number(selectedTxn?.outstanding_balance || 0)
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Payment amount must be greater than zero.')
      return
    }
    if (amt > maxAllowed) {
      toast.error(`Amount cannot exceed remaining balance (${formatCurrency(maxAllowed, currency)}).`)
      return
    }

    setSaving(true)
    try {
      const res = await recordPayment(form)
      setModalOpen(false)
      setForm({
        transaction_id: '',
        amount: '',
        payment_method: 'Bank Transfer',
        payment_date: toInputDate(),
        description: '',
        notes: '',
        generate_receipt: true,
      })
      toast.success(
        res?.receipt?.receipt_number
          ? `Payment recorded and receipt ${res.receipt.receipt_number} issued.`
          : 'Payment recorded successfully.'
      )
      await load()
      if (res?.receipt?.id) {
        const freshReceipts = await listReceipts()
        const full = freshReceipts.find((r) => r.id === res.receipt.id)
        if (full) setPreviewReceipt(full)
      }
    } catch (err) {
      toast.error(err.message || 'Could not record payment.')
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateReceipt = async (payment) => {
    try {
      const rec = await generateReceiptForPayment(payment.id)
      toast.success(`Receipt ${rec.receipt_number} generated.`)
      await load()
      const freshReceipts = await listReceipts()
      const full = freshReceipts.find((r) => r.id === rec.id)
      if (full) setPreviewReceipt(full)
    } catch (err) {
      toast.error(err.message || 'Could not generate receipt.')
    }
  }

  const handleReverse = async (payment) => {
    const reason = window.prompt(
      `Enter a mandatory reason to reverse payment ${payment.payment_reference} (${formatCurrency(payment.amount, currency)}). The original record will be preserved and its receipt voided:`
    )
    if (!reason || reason.trim().length < 3) return
    try {
      await reversePayment(payment.id, reason.trim())
      toast.success('Payment reversed and transaction balance recalculated.')
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not reverse payment.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Payment Ledger</h1>
          <p className="text-xs text-slate-500">
            Record verified client payments, inspect breakdowns, and issue official receipts
          </p>
        </div>
        {canRecordPayment && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by payment ref, transaction ref, client, or description..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Payment Methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-700"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            Clear date
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState label="Loading payments..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No payment records found"
          description="Record a payment against an active transaction to update balances and generate receipts."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Payment Ref</th>
                  <th className="px-4 py-3">Client & Transaction</th>
                  <th className="px-4 py-3">Method & Date</th>
                  <th className="px-4 py-3">Recorded By</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const rec = receiptsMap.get(p.id)
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-slate-900">{p.payment_reference}</p>
                        <p className="max-w-[190px] truncate text-[11px] text-slate-500">{p.description}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {p.transaction?.client?.full_name || '—'}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {p.transaction?.transaction_reference || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{p.payment_method}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(p.payment_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.recorder?.full_name || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatCurrency(p.amount, currency)}
                      </td>
                      <td className="px-4 py-3">
                        {rec ? (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(rec)}
                            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-700 hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {rec.receipt_number}
                          </button>
                        ) : p.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateReceipt(p)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Issue Receipt
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge value={p.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isAdminOrOwner && p.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleReverse(p)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            title="Reverse payment with audit trail"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Payment & Issue Receipt"
        subtitle="Only unpaid balances on active transactions can be settled"
        size="md"
      >
        {transactions.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            There are no transactions with outstanding balances available to record payments against.
            Create a transaction first under <strong>Transactions</strong>.
          </div>
        ) : (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Transaction *</label>
              <select
                required
                value={form.transaction_id}
                onChange={(e) => handleTransactionChange(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                <option value="">Select transaction with balance...</option>
                {transactions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.transaction_reference} — {t.client?.full_name} (Bal:{' '}
                    {formatCurrency(t.outstanding_balance, currency)})
                  </option>
                ))}
              </select>
            </div>

            {selectedTxn && (
              <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div>
                  <p className="text-slate-500">Agreed</p>
                  <p className="font-mono font-semibold">{formatCurrency(selectedTxn.total_amount, currency)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Paid</p>
                  <p className="font-mono font-semibold text-emerald-700">
                    {formatCurrency(selectedTxn.amount_paid, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Remaining</p>
                  <p className="font-mono font-bold text-amber-700">
                    {formatCurrency(selectedTxn.outstanding_balance, currency)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Amount Received ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedTxn ? Number(selectedTxn.outstanding_balance) : undefined}
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Method *</label>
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
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Date *</label>
                <input
                  type="date"
                  required
                  value={form.payment_date}
                  onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description *</label>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. Second installment payment"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Bank transfer reference, cheque number, or MoMo transaction ID..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.generate_receipt}
                onChange={(e) => setForm({ ...form, generate_receipt: e.target.checked })}
                className="rounded border-slate-300 text-slate-900"
              />
              Automatically generate official BrillaAgency receipt (BA-REC-YYYY-NNNN)
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                Save Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ReceiptPreviewModal
        receipt={previewReceipt}
        open={Boolean(previewReceipt)}
        onClose={() => setPreviewReceipt(null)}
        onUpdated={(next) => {
          setPreviewReceipt(next)
          load()
        }}
      />
    </div>
  )
}
