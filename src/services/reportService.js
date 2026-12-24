import { assertSupabaseOk, supabase } from './supabase'
import { getDateRangeBounds } from '../utils/date'

function inBounds(dateStr, start, end) {
  if (!dateStr) return false
  const t = new Date(dateStr).getTime()
  return t >= start.getTime() && t <= end.getTime()
}

export async function fetchReportsData({ rangePreset = 'year', customStart = '', customEnd = '' } = {}) {
  const [txnRes, payRes, recRes, staffRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('*, client:clients(full_name), property:properties(title, property_reference), assignee:profiles!transactions_assigned_to_fkey(id, full_name)')
      .eq('is_deleted', false)
      .order('transaction_date', { ascending: false }),
    supabase
      .from('payments')
      .select('*, recorder:profiles!payments_recorded_by_fkey(id, full_name), transaction:transactions(transaction_reference, transaction_type, client:clients(full_name))')
      .order('payment_date', { ascending: false }),
    supabase
      .from('receipts')
      .select('*, client:clients(full_name), transaction:transactions(transaction_reference)')
      .order('issued_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name, email, role, status')
      .order('full_name', { ascending: true }),
  ])

  assertSupabaseOk(txnRes.error, 'Failed to load transaction report data.')
  assertSupabaseOk(payRes.error, 'Failed to load payment report data.')
  assertSupabaseOk(recRes.error, 'Failed to load receipt report data.')
  assertSupabaseOk(staffRes.error, 'Failed to load staff report data.')

  const { start, end } = getDateRangeBounds(rangePreset, customStart, customEnd)

  const transactions = (txnRes.data || []).filter((t) =>
    inBounds(t.transaction_date || t.created_at, start, end)
  )
  const payments = (payRes.data || []).filter((p) =>
    inBounds(p.payment_date || p.created_at, start, end)
  )
  const completedPayments = payments.filter((p) => p.status === 'completed')
  const receipts = (recRes.data || []).filter((r) => inBounds(r.issued_at, start, end))
  const staff = staffRes.data || []

  // Financial summaries
  const totalRevenue = completedPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const activeTxns = transactions.filter((t) => t.transaction_status !== 'Cancelled')
  const totalAgreedVolume = activeTxns.reduce((s, t) => s + Number(t.total_amount || 0), 0)
  const outstandingBalance = activeTxns.reduce((s, t) => s + Number(t.outstanding_balance || 0), 0)
  const overdueTransactions = activeTxns.filter((t) => t.payment_status === 'Overdue')

  // Revenue by month
  const byMonthMap = new Map()
  completedPayments.forEach((p) => {
    const key = String(p.payment_date || p.created_at).slice(0, 7)
    const entry = byMonthMap.get(key) || { month: key, revenue: 0, count: 0 }
    entry.revenue += Number(p.amount || 0)
    entry.count += 1
    byMonthMap.set(key, entry)
  })
  const revenueByMonth = Array.from(byMonthMap.values()).sort((a, b) => a.month.localeCompare(b.month))

  // Revenue by transaction type (based on payments linked to transaction type)
  const byTypeMap = new Map()
  completedPayments.forEach((p) => {
    const type = p.transaction?.transaction_type || 'Other'
    const entry = byTypeMap.get(type) || { type, revenue: 0, payments: 0 }
    entry.revenue += Number(p.amount || 0)
    entry.payments += 1
    byTypeMap.set(type, entry)
  })

  // Payment method breakdown
  const byMethodMap = new Map()
  completedPayments.forEach((p) => {
    const method = p.payment_method || 'Other'
    const entry = byMethodMap.get(method) || { method, amount: 0, count: 0 }
    entry.amount += Number(p.amount || 0)
    entry.count += 1
    byMethodMap.set(method, entry)
  })

  // Staff performance
  const staffReports = staff.map((member) => {
    const memberTxns = transactions.filter((t) => t.assigned_to === member.id || t.created_by === member.id)
    const memberPayments = completedPayments.filter((p) => p.recorded_by === member.id)
    const memberReceipts = receipts.filter((r) => r.issued_by === member.id && r.receipt_status === 'issued')
    return {
      id: member.id,
      full_name: member.full_name,
      role: member.role,
      status: member.status,
      transactionsCount: memberTxns.length,
      transactionsValue: memberTxns.reduce((s, t) => s + Number(t.total_amount || 0), 0),
      paymentsCount: memberPayments.length,
      paymentsCollected: memberPayments.reduce((s, p) => s + Number(p.amount || 0), 0),
      receiptsCount: memberReceipts.length,
    }
  })

  return {
    summary: {
      totalRevenue,
      totalAgreedVolume,
      outstandingBalance,
      overdueCount: overdueTransactions.length,
      overdueAmount: overdueTransactions.reduce((s, t) => s + Number(t.outstanding_balance || 0), 0),
      completedCount: transactions.filter((t) => t.transaction_status === 'Completed').length,
      pendingCount: transactions.filter((t) => t.transaction_status === 'Pending').length,
      cancelledCount: transactions.filter((t) => t.transaction_status === 'Cancelled').length,
      salesCount: transactions.filter((t) => ['Property Sale', 'Land Sale'].includes(t.transaction_type)).length,
      rentalsCount: transactions.filter((t) => ['Property Rental', 'Property Lease'].includes(t.transaction_type)).length,
    },
    revenueByMonth,
    revenueByType: Array.from(byTypeMap.values()),
    paymentMethodBreakdown: Array.from(byMethodMap.values()),
    overdueTransactions,
    transactions,
    payments,
    receipts,
    staffReports,
  }
}
