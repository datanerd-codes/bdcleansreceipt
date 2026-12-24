import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  ArrowLeftRight,
  Building2,
  CreditCard,
  FilePlus2,
  FileText,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useCompany } from '../contexts/CompanyContext'
import { useToast } from '../contexts/ToastContext'
import { fetchDashboardData } from '../services/dashboardService'
import { DATE_RANGE_OPTIONS } from '../utils/constants'
import { formatCompactCurrency, formatCurrency } from '../utils/currency'
import { formatDate, formatDateTime, getGreeting } from '../utils/date'
import Badge from '../components/common/Badge'
import LoadingState from '../components/common/LoadingState'

const CHART_COLORS = ['#0A2E57', '#AF6F1F', '#0F766E', '#16467D', '#64748B', '#CB8C37']

export default function Dashboard() {
  const { profile, canRecordPayment } = useAuth()
  const { company } = useCompany()
  const toast = useToast()
  const navigate = useNavigate()

  const [rangePreset, setRangePreset] = useState('month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const currency = company.currency || 'GHS'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchDashboardData({ rangePreset, customStart, customEnd })
      setData(res)
    } catch (err) {
      toast.error(err.message || 'Could not load dashboard metrics.')
    } finally {
      setLoading(false)
    }
  }, [rangePreset, customStart, customEnd, toast])

  useEffect(() => {
    load()
  }, [load])

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  if (loading && !data) return <LoadingState label="Loading financial overview..." />

  const metrics = data?.metrics || {}
  const charts = data?.charts || {}
  const recent = data?.recent || {}

  const statCards = [
    {
      label: 'Total Revenue Collected',
      value: formatCurrency(metrics.totalRevenueCollected, currency),
      icon: Wallet,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Outstanding Payments',
      value: formatCurrency(metrics.outstandingPayments, currency),
      icon: TrendingUp,
      tone: 'text-[#8f5815] bg-[#fcf7ef] border-[#eed4ad]',
    },
    {
      label: 'Total Transactions',
      value: String(metrics.totalTransactions ?? 0),
      icon: ArrowLeftRight,
      tone: 'text-[#0A2E57] bg-[#f0f4f9] border-[#dce6f2]',
    },
    {
      label: 'Total Receipts Issued',
      value: String(metrics.totalReceiptsIssued ?? 0),
      icon: FileText,
      tone: 'text-[#113a69] bg-[#f0f4f9] border-[#dce6f2]',
    },
    {
      label: 'Total Clients',
      value: String(metrics.allClientsCount ?? 0),
      sub: rangePreset !== 'all' ? `${metrics.totalClients ?? 0} in period` : null,
      icon: Users,
      tone: 'text-[#8f5815] bg-[#fcf7ef] border-[#eed4ad]',
    },
    {
      label: 'Active Properties',
      value: String(metrics.activeProperties ?? 0),
      sub: `${metrics.totalPropertiesCount ?? 0} total listed`,
      icon: Building2,
      tone: 'text-[#0A2E57] bg-[#f0f4f9] border-[#dce6f2]',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Action Header */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {getGreeting()}, {profile?.full_name || 'Team Member'}
          </h1>
          <p className="mt-1 text-xs text-slate-500">{todayFormatted}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={rangePreset}
            onChange={(e) => setRangePreset(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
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
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          {canRecordPayment && (
            <button
              type="button"
              onClick={() => navigate('/payments?new=1')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2E57] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0D3A6E]"
            >
              <FilePlus2 className="h-4 w-4 text-[#CB8C37]" />
              Create Receipt
            </button>
          )}
        </div>
      </div>

      {/* 6 Financial Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="flex items-start justify-between rounded-lg border border-slate-200 bg-white p-5"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {card.value}
                </p>
                {card.sub && <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>}
              </div>
              <div className={`rounded-md border p-2.5 ${card.tone}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Financial Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Monthly Revenue Chart */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Monthly Revenue Overview</h2>
              <p className="text-xs text-slate-500">Collected payments vs agreed deal volume (6 months)</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlySeries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => formatCompactCurrency(v, currency)}
                />
                <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                <Bar dataKey="agreed" name="Agreed Volume" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="collected" name="Revenue Collected" fill="#0A2E57" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Outstanding vs Collected */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Collected vs Outstanding</h2>
            <p className="text-xs text-slate-500">Receivables health for selected period</p>
          </div>
          <div className="h-64 w-full">
            {(charts.collectionComparison || []).some((d) => d.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.collectionComparison}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    <Cell fill="#0A2E57" />
                    <Cell fill="#AF6F1F" />
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No receivables recorded in this period
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-center gap-6 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0A2E57]" />
              <span className="text-slate-600">Collected</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#AF6F1F]" />
              <span className="text-slate-600">Outstanding</span>
            </div>
          </div>
        </div>

        {/* Payment Collection Trends */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Payment Collection Trend</h2>
            <p className="text-xs text-slate-500">Monthly cash inflow trajectory</p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlySeries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => formatCompactCurrency(v, currency)}
                />
                <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                <Area
                  type="monotone"
                  dataKey="collected"
                  name="Collected"
                  stroke="#AF6F1F"
                  fill="#fcf7ef"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Transaction Distribution */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Transaction Distribution</h2>
            <p className="text-xs text-slate-500">Deal count & value by category</p>
          </div>
          {(charts.transactionDistribution || []).length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-slate-400">
              No transactions in this period
            </div>
          ) : (
            <div className="space-y-3">
              {charts.transactionDistribution.map((item, idx) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.name}</span>
                    <span className="font-mono text-slate-900">
                      {item.count} • {formatCurrency(item.volume, currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(8, (item.count / Math.max(1, metrics.totalTransactions)) * 100))}%`,
                        backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recent Receipts & Payments */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CreditCard className="h-4 w-4 text-slate-500" />
              Recent Payments & Receipts
            </h2>
            <button
              type="button"
              onClick={() => navigate('/receipts')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              View all
            </button>
          </div>

          {(recent.payments || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {p.transaction?.client?.full_name || 'Client'} •{' '}
                      <span className="font-mono text-slate-600">{p.payment_reference}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.payment_method} • {formatDate(p.payment_date)}
                    </p>
                  </div>
                  <div className="ml-3 flex items-center gap-2">
                    <Badge value={p.status} />
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatCurrency(p.amount, currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ArrowLeftRight className="h-4 w-4 text-slate-500" />
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              View all
            </button>
          </div>

          {(recent.transactions || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No transactions created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {t.client?.full_name || 'Client'} • {t.transaction_type}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      <span className="font-mono">{t.transaction_reference}</span>
                      {t.property?.title ? ` • ${t.property.title}` : ''}
                    </p>
                  </div>
                  <div className="ml-3 flex items-center gap-2">
                    <Badge value={t.payment_status} />
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatCurrency(t.total_amount, currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Newly Registered Clients */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-500" />
              Newly Registered Clients
            </h2>
            <button
              type="button"
              onClick={() => navigate('/clients')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              View all
            </button>
          </div>
          {(recent.clients || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No clients registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.clients.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{c.full_name}</p>
                    <p className="text-[11px] text-slate-500">{c.phone}</p>
                  </div>
                  <span className="text-[11px] text-slate-500">{formatDate(c.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Staff Activity Log */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-slate-500" />
              Recent Staff Activities
            </h2>
          </div>
          {(recent.activities || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No staff activities logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.activities.slice(0, 6).map((a) => (
                <div key={a.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{a.user_name || 'System'}</span>
                    <span className="text-[11px] text-slate-400">{formatDateTime(a.created_at)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600">{a.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
