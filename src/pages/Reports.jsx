import { useCallback, useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download, FileSpreadsheet, Printer } from 'lucide-react'
import Badge from '../components/common/Badge'
import LoadingState from '../components/common/LoadingState'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { fetchReportsData } from '../services/reportService'
import { DATE_RANGE_OPTIONS } from '../utils/constants'
import { formatCompactCurrency, formatCurrency } from '../utils/currency'
import { formatDate } from '../utils/date'
import { exportReportPdf, exportToExcel } from '../utils/exportUtils'

export default function Reports() {
  const { company } = useCompany()
  const toast = useToast()
  const currency = company.currency || 'GHS'

  const [tab, setTab] = useState('financial')
  const [rangePreset, setRangePreset] = useState('year')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchReportsData({ rangePreset, customStart, customEnd })
      setData(res)
    } catch (err) {
      toast.error(err.message || 'Could not load reports.')
    } finally {
      setLoading(false)
    }
  }, [rangePreset, customStart, customEnd, toast])

  useEffect(() => {
    load()
  }, [load])

  const handleExcelExport = () => {
    if (!data) return
    exportToExcel(
      [
        {
          name: 'Financial Summary',
          rows: [
            { Metric: 'Total Revenue Collected', Amount: data.summary.totalRevenue },
            { Metric: 'Total Agreed Volume', Amount: data.summary.totalAgreedVolume },
            { Metric: 'Outstanding Balance', Amount: data.summary.outstandingBalance },
            { Metric: 'Overdue Amount', Amount: data.summary.overdueAmount },
          ],
        },
        {
          name: 'Transactions',
          rows: data.transactions.map((t) => ({
            Reference: t.transaction_reference,
            Date: t.transaction_date,
            Client: t.client?.full_name || '',
            Property: t.property?.title || '',
            Type: t.transaction_type,
            Agreed: Number(t.total_amount),
            Paid: Number(t.amount_paid),
            Outstanding: Number(t.outstanding_balance),
            PaymentStatus: t.payment_status,
            TransactionStatus: t.transaction_status,
          })),
        },
        {
          name: 'Payments',
          rows: data.payments.map((p) => ({
            Reference: p.payment_reference,
            Date: p.payment_date,
            Client: p.transaction?.client?.full_name || '',
            Transaction: p.transaction?.transaction_reference || '',
            Method: p.payment_method,
            Amount: Number(p.amount),
            Status: p.status,
            RecordedBy: p.recorder?.full_name || '',
          })),
        },
        {
          name: 'Staff Performance',
          rows: data.staffReports.map((s) => ({
            Name: s.full_name,
            Role: s.role,
            TransactionsHandled: s.transactionsCount,
            TransactionValue: s.transactionsValue,
            PaymentsRecorded: s.paymentsCount,
            RevenueCollected: s.paymentsCollected,
            ReceiptsIssued: s.receiptsCount,
          })),
        },
      ],
      `BrillaAgency-Report-${rangePreset}.xlsx`
    )
    toast.success('Excel workbook exported.')
  }

  const handlePdfExport = async () => {
    if (!data) return
    const rangeLabel = DATE_RANGE_OPTIONS.find((o) => o.value === rangePreset)?.label || rangePreset
    if (tab === 'staff') {
      await exportReportPdf({
        title: 'Staff Performance Report',
        subtitle: `Period: ${rangeLabel}`,
        company,
        filename: `BrillaAgency-Staff-Report-${rangePreset}.pdf`,
        summary: [
          { label: 'Total Revenue', value: formatCurrency(data.summary.totalRevenue, currency) },
          { label: 'Transactions', value: String(data.transactions.length) },
          { label: 'Receipts Issued', value: String(data.receipts.length) },
        ],
        columns: [
          { key: 'full_name', label: 'Staff Name' },
          { key: 'role', label: 'Role' },
          { key: 'transactionsCount', label: 'Transactions' },
          { key: 'paymentsCount', label: 'Payments' },
          { key: 'collectedFmt', label: 'Revenue Collected' },
          { key: 'receiptsCount', label: 'Receipts' },
        ],
        rows: data.staffReports.map((s) => ({
          ...s,
          collectedFmt: formatCurrency(s.paymentsCollected, currency),
        })),
      })
    } else {
      await exportReportPdf({
        title: tab === 'transactions' ? 'Transaction Report' : 'Financial Report',
        subtitle: `Period: ${rangeLabel}`,
        company,
        filename: `BrillaAgency-${tab}-Report-${rangePreset}.pdf`,
        summary: [
          { label: 'Revenue Collected', value: formatCurrency(data.summary.totalRevenue, currency) },
          { label: 'Agreed Volume', value: formatCurrency(data.summary.totalAgreedVolume, currency) },
          { label: 'Outstanding', value: formatCurrency(data.summary.outstandingBalance, currency) },
          { label: 'Overdue Deals', value: String(data.summary.overdueCount) },
        ],
        columns: [
          { key: 'transaction_reference', label: 'Ref' },
          { key: 'clientName', label: 'Client' },
          { key: 'transaction_type', label: 'Type' },
          { key: 'agreedFmt', label: 'Agreed' },
          { key: 'paidFmt', label: 'Paid' },
          { key: 'balFmt', label: 'Outstanding' },
          { key: 'payment_status', label: 'Status' },
        ],
        rows: data.transactions.map((t) => ({
          ...t,
          clientName: t.client?.full_name || '—',
          agreedFmt: formatCurrency(t.total_amount, currency),
          paidFmt: formatCurrency(t.amount_paid, currency),
          balFmt: formatCurrency(t.outstanding_balance, currency),
        })),
      })
    }
    toast.success('PDF report exported.')
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-xs text-slate-500">
            Real-time financial, transaction, and staff performance reporting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={rangePreset}
            onChange={(e) => setRangePreset(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            {DATE_RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {rangePreset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
          <button
            type="button"
            onClick={handlePdfExport}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={handleExcelExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Report Category Tabs */}
      <div className="no-print flex gap-1 border-b border-slate-200">
        {[
          { id: 'financial', label: 'Financial Reports' },
          { id: 'transactions', label: 'Transaction Reports' },
          { id: 'staff', label: 'Staff Reports' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold ${
              tab === t.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <LoadingState label="Generating report..." />
      ) : tab === 'financial' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Total Revenue Collected</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700">
                {formatCurrency(data.summary.totalRevenue, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Outstanding Balances</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-700">
                {formatCurrency(data.summary.outstandingBalance, currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Overdue Transactions</p>
              <p className="mt-1 font-mono text-xl font-bold text-rose-700">
                {data.summary.overdueCount} ({formatCurrency(data.summary.overdueAmount, currency)})
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Total Agreed Deal Value</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                {formatCurrency(data.summary.totalAgreedVolume, currency)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Revenue by Month</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueByMonth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompactCurrency(v, currency)} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Bar dataKey="revenue" name="Revenue" fill="#0f172a" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Payment Method Breakdown</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {data.paymentMethodBreakdown.length === 0 ? (
                  <p className="py-4 text-slate-400">No payments in selected period.</p>
                ) : (
                  data.paymentMethodBreakdown.map((m) => (
                    <div key={m.method} className="flex items-center justify-between py-2.5">
                      <span className="font-medium text-slate-800">
                        {m.method} ({m.count})
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatCurrency(m.amount, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <h2 className="pt-2 text-sm font-semibold text-slate-900">Revenue by Transaction Type</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {data.revenueByType.length === 0 ? (
                  <p className="py-4 text-slate-400">No revenue by type in selected period.</p>
                ) : (
                  data.revenueByType.map((t) => (
                    <div key={t.type} className="flex items-center justify-between py-2.5">
                      <span className="font-medium text-slate-800">
                        {t.type} ({t.payments} payments)
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatCurrency(t.revenue, currency)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {data.overdueTransactions.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-rose-200 bg-white">
              <div className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-900">
                Overdue Transactions ({data.overdueTransactions.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Reference</th>
                    <th className="px-4 py-2">Client</th>
                    <th className="px-4 py-2">Due Date</th>
                    <th className="px-4 py-2 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.overdueTransactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2 font-mono font-semibold">{t.transaction_reference}</td>
                      <td className="px-4 py-2">{t.client?.full_name}</td>
                      <td className="px-4 py-2">{formatDate(t.due_date)}</td>
                      <td className="px-4 py-2 text-right font-mono font-bold text-rose-700">
                        {formatCurrency(t.outstanding_balance, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'transactions' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[
              { label: 'Property & Land Sales', val: data.summary.salesCount },
              { label: 'Rentals & Leases', val: data.summary.rentalsCount },
              { label: 'Completed Deals', val: data.summary.completedCount },
              { label: 'Pending Deals', val: data.summary.pendingCount },
              { label: 'Cancelled Deals', val: data.summary.cancelledCount },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{item.val}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Property</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Agreed</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold">{t.transaction_reference}</td>
                      <td className="px-4 py-2.5">{t.client?.full_name || '—'}</td>
                      <td className="px-4 py-2.5">{t.property?.title || '—'}</td>
                      <td className="px-4 py-2.5">{t.transaction_type}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(t.total_amount, currency)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                        {formatCurrency(t.amount_paid, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                        {formatCurrency(t.outstanding_balance, currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge value={t.transaction_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Transactions</th>
                  <th className="px-4 py-3 text-right">Deal Value</th>
                  <th className="px-4 py-3 text-right">Payments Recorded</th>
                  <th className="px-4 py-3 text-right">Revenue Collected</th>
                  <th className="px-4 py-3 text-right">Receipts Issued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.staffReports.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{s.full_name}</td>
                    <td className="px-4 py-3">{s.role}</td>
                    <td className="px-4 py-3 text-right font-mono">{s.transactionsCount}</td>
                    <td className="px-4 py-3 text-right font-mono">
                      {formatCurrency(s.transactionsValue, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{s.paymentsCount}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700">
                      {formatCurrency(s.paymentsCollected, currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{s.receiptsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
