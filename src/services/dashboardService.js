import { assertSupabaseOk, supabase } from './supabase'
import { getDateRangeBounds } from '../utils/date'

function inBounds(dateStr, start, end) {
  if (!dateStr) return false
  const t = new Date(dateStr).getTime()
  return t >= start.getTime() && t <= end.getTime()
}

export async function fetchDashboardData({ rangePreset = 'month', customStart = '', customEnd = '' } = {}) {
  const [txnRes, payRes, recRes, clientRes, propRes, logRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, transaction_reference, transaction_type, total_amount, amount_paid, outstanding_balance, payment_status, transaction_status, transaction_date, created_at, client:clients(full_name), property:properties(title)')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false }),
    supabase
      .from('payments')
      .select('id, payment_reference, amount, payment_method, payment_date, status, created_at, transaction:transactions(transaction_reference, client:clients(full_name))')
      .order('created_at', { ascending: false }),
    supabase
      .from('receipts')
      .select('id, receipt_number, amount, payment_method, issued_at, issued_by_name, receipt_status, client:clients(full_name)')
      .order('issued_at', { ascending: false }),
    supabase
      .from('clients')
      .select('id, full_name, phone, created_at')
      .eq('is_archived', false)
      .order('created_at', { ascending: false }),
    supabase
      .from('properties')
      .select('id, title, status, is_archived, created_at')
      .eq('is_archived', false),
    supabase
      .from('activity_logs')
      .select('id, user_name, user_role, action, entity_type, description, created_at')
      .order('created_at', { ascending: false })
      .limit(12),
  ])

  assertSupabaseOk(txnRes.error, 'Failed to load dashboard transactions.')
  assertSupabaseOk(payRes.error, 'Failed to load dashboard payments.')
  assertSupabaseOk(recRes.error, 'Failed to load dashboard receipts.')
  assertSupabaseOk(clientRes.error, 'Failed to load dashboard clients.')
  assertSupabaseOk(propRes.error, 'Failed to load dashboard properties.')
  assertSupabaseOk(logRes.error, 'Failed to load dashboard activity.')

  const { start, end } = getDateRangeBounds(rangePreset, customStart, customEnd)
  const transactions = txnRes.data || []
  const payments = payRes.data || []
  const receipts = recRes.data || []
  const clients = clientRes.data || []
  const properties = propRes.data || []
  const logs = logRes.data || []

  const filteredTxns = transactions.filter((t) => inBounds(t.transaction_date || t.created_at, start, end))
  const completedPayments = payments.filter((p) => p.status === 'completed')
  const filteredPayments = completedPayments.filter((p) => inBounds(p.payment_date || p.created_at, start, end))
  const filteredReceipts = receipts.filter(
    (r) => r.receipt_status === 'issued' && inBounds(r.issued_at, start, end)
  )
  const filteredClients = clients.filter((c) => inBounds(c.created_at, start, end))

  const totalRevenueCollected = filteredPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const outstandingPayments = filteredTxns
    .filter((t) => t.transaction_status !== 'Cancelled')
    .reduce((sum, t) => sum + Number(t.outstanding_balance || 0), 0)
  const totalTransactions = filteredTxns.length
  const totalReceiptsIssued = filteredReceipts.length
  const totalClients = rangePreset === 'all' ? clients.length : filteredClients.length
  const activeProperties = properties.filter((p) => ['Available', 'Reserved', 'Occupied'].includes(p.status)).length

  // Monthly Revenue & Trend Chart (last 6 months or range-aware)
  const monthBuckets = new Map()
  const now = new Date()
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    monthBuckets.set(key, {
      month: d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
      collected: 0,
      agreed: 0,
      paymentCount: 0,
    })
  }

  completedPayments.forEach((p) => {
    const key = String(p.payment_date || p.created_at).slice(0, 7)
    const b = monthBuckets.get(key)
    if (b) {
      b.collected += Number(p.amount || 0)
      b.paymentCount += 1
    }
  })

  transactions
    .filter((t) => t.transaction_status !== 'Cancelled')
    .forEach((t) => {
      const key = String(t.transaction_date || t.created_at).slice(0, 7)
      const b = monthBuckets.get(key)
      if (b) {
        b.agreed += Number(t.total_amount || 0)
      }
    })

  // Transaction type distribution
  const typeMap = new Map()
  filteredTxns.forEach((t) => {
    const cur = typeMap.get(t.transaction_type) || { name: t.transaction_type, count: 0, volume: 0 }
    cur.count += 1
    cur.volume += Number(t.total_amount || 0)
    typeMap.set(t.transaction_type, cur)
  })

  const totalCollectedAllTime = filteredTxns
    .filter((t) => t.transaction_status !== 'Cancelled')
    .reduce((sum, t) => sum + Number(t.amount_paid || 0), 0)

  const collectionComparison = [
    { name: 'Collected', value: totalCollectedAllTime },
    { name: 'Outstanding', value: outstandingPayments },
  ]

  return {
    metrics: {
      totalRevenueCollected,
      outstandingPayments,
      totalTransactions,
      totalReceiptsIssued,
      totalClients,
      allClientsCount: clients.length,
      activeProperties,
      totalPropertiesCount: properties.length,
    },
    charts: {
      monthlySeries: Array.from(monthBuckets.values()),
      transactionDistribution: Array.from(typeMap.values()),
      collectionComparison,
    },
    recent: {
      receipts: receipts.slice(0, 5),
      payments: payments.slice(0, 5),
      clients: clients.slice(0, 5),
      transactions: transactions.slice(0, 5),
      activities: logs.slice(0, 8),
    },
  }
}
