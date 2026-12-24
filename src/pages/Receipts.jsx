import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Eye, FileText, Plus, Search } from 'lucide-react'
import Badge from '../components/common/Badge'
import EmptyState from '../components/common/EmptyState'
import LoadingState from '../components/common/LoadingState'
import ReceiptPreviewModal from '../components/receipts/ReceiptPreviewModal'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { listReceipts, logReceiptEvent } from '../services/receiptService'
import { PAYMENT_METHODS } from '../utils/constants'
import { formatCurrency } from '../utils/currency'
import { formatDateTime } from '../utils/date'
import { downloadReceiptPdf } from '../utils/receiptPdf'

export default function Receipts() {
  const { canRecordPayment } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const navigate = useNavigate()
  const currency = company.currency || 'GHS'

  const [receipts, setReceipts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [preview, setPreview] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listReceipts()
      setReceipts(data)
    } catch (err) {
      toast.error(err.message || 'Could not load receipts.')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return receipts.filter((r) => {
      if (methodFilter !== 'all' && r.payment_method !== methodFilter) return false
      if (statusFilter !== 'all' && r.receipt_status !== statusFilter) return false
      if (!q) return true
      return (
        r.receipt_number.toLowerCase().includes(q) ||
        r.client_name.toLowerCase().includes(q) ||
        r.transaction_reference.toLowerCase().includes(q) ||
        (r.property_title || '').toLowerCase().includes(q) ||
        (r.payment_description || '').toLowerCase().includes(q)
      )
    })
  }, [receipts, search, methodFilter, statusFilter])

  const handleQuickDownload = async (r) => {
    try {
      await downloadReceiptPdf(r, company)
      await logReceiptEvent('receipt_pdf_downloaded', r.id, `Downloaded PDF ${r.receipt_number}`)
      toast.success(`Downloaded ${r.receipt_number}.pdf`)
    } catch (err) {
      toast.error(err.message || 'Could not download PDF.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Official Receipts</h1>
          <p className="text-xs text-slate-500">
            Sequential BA-REC-YYYY-NNNN receipts backed by verified payment records
          </p>
        </div>
        {canRecordPayment && (
          <button
            type="button"
            onClick={() => navigate('/payments?new=1')}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Record Payment & Issue Receipt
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
            placeholder="Search by receipt number, client, property, or transaction ref..."
            className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="issued">Issued</option>
          <option value="voided">Voided</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading receipt history..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No receipts issued yet"
          description="Receipts are generated strictly from verified payments so financial records always stay balanced."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Receipt No.</th>
                  <th className="px-4 py-3">Client & Property</th>
                  <th className="px-4 py-3">Method & Issued</th>
                  <th className="px-4 py-3">Issued By</th>
                  <th className="px-4 py-3 text-right">Amount Paid</th>
                  <th className="px-4 py-3 text-right">Balance After</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-slate-900">{r.receipt_number}</p>
                      <p className="font-mono text-[11px] text-slate-500">{r.transaction_reference}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.client_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.property_title || r.transaction_type}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{r.payment_method}</p>
                      <p className="text-[11px] text-slate-500">{formatDateTime(r.issued_at)}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.issued_by_name}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                      {formatCurrency(r.amount, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                      {formatCurrency(r.outstanding_balance_after, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={r.receipt_status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreview(r)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickDownload(r)}
                          className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                          title="Download PDF"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ReceiptPreviewModal
        receipt={preview}
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        onUpdated={(next) => {
          setPreview(next)
          setReceipts((prev) => prev.map((item) => (item.id === next.id ? next : item)))
        }}
      />
    </div>
  )
}
