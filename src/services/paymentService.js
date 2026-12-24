import { assertSupabaseOk, supabase } from './supabase'

export async function listPayments() {
  const { data, error } = await supabase
    .from('payments')
    .select(
      '*, recorder:profiles!payments_recorded_by_fkey(id, full_name), transaction:transactions(id, transaction_reference, transaction_type, total_amount, amount_paid, outstanding_balance, client:clients(id, full_name, phone, email), property:properties(id, title, property_reference, location)), receipt:receipts(id, receipt_number, receipt_status)'
    )
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })
  assertSupabaseOk(error, 'Failed to load payment records.')
  return data || []
}

export async function recordPayment(payload) {
  const { data, error } = await supabase.rpc('record_payment', {
    p_transaction_id: payload.transaction_id,
    p_amount: Number(payload.amount),
    p_payment_method: payload.payment_method,
    p_payment_date: payload.payment_date,
    p_description: payload.description,
    p_notes: payload.notes || null,
    p_generate_receipt: payload.generate_receipt !== false,
  })
  assertSupabaseOk(error, 'Could not record payment.')
  return data
}

export async function reversePayment(paymentId, reason) {
  const { data, error } = await supabase.rpc('reverse_payment', {
    p_payment_id: paymentId,
    p_reason: reason,
  })
  assertSupabaseOk(error, 'Could not reverse payment.')
  return data
}
