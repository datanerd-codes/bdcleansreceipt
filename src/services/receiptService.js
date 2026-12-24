import { assertSupabaseOk, supabase } from './supabase'

export function normalizeReceiptRow(r) {
  if (!r) return null
  return {
    ...r,
    client_name: r.client?.full_name || r.client_name || '—',
    client_phone: r.client?.phone || r.client_phone || '',
    client_email: r.client?.email || r.client_email || '',
    client_address: r.client?.address || r.client_address || '',
    transaction_reference: r.transaction?.transaction_reference || r.transaction_reference || '—',
    transaction_type: r.transaction?.transaction_type || r.transaction_type || '—',
    total_amount: r.transaction?.total_amount ?? r.total_amount ?? r.amount,
    total_paid_on_txn: r.transaction?.amount_paid ?? r.total_paid_on_txn ?? r.amount,
    property_title: r.transaction?.property?.title || r.property_title || '',
    property_reference: r.transaction?.property?.property_reference || r.property_reference || '',
    property_location: r.transaction?.property?.location || r.property_location || '',
    payment_reference: r.payment?.payment_reference || r.payment_reference || '',
    payment_date: r.payment?.payment_date || r.payment_date || r.issued_at,
  }
}

export async function listReceipts() {
  const { data, error } = await supabase
    .from('receipts')
    .select(
      '*, client:clients(id, full_name, phone, email, address), payment:payments(id, payment_reference, payment_date, status), transaction:transactions(id, transaction_reference, transaction_type, total_amount, amount_paid, property:properties(id, title, property_reference, location))'
    )
    .order('issued_at', { ascending: false })
  assertSupabaseOk(error, 'Failed to load receipts.')
  return (data || []).map(normalizeReceiptRow)
}

export async function generateReceiptForPayment(paymentId) {
  const { data, error } = await supabase.rpc('generate_receipt_for_payment', {
    p_payment_id: paymentId,
  })
  assertSupabaseOk(error, 'Could not generate receipt for this payment.')
  return data?.receipt
}

export async function setReceiptPublicShare(receiptId, isPublic) {
  const { data, error } = await supabase
    .from('receipts')
    .update({ is_public: Boolean(isPublic) })
    .eq('id', receiptId)
    .select('id, is_public, public_token')
    .single()
  assertSupabaseOk(error, 'Could not update receipt share setting.')
  return data
}

export async function getPublicReceiptBundle(token) {
  const { data, error } = await supabase.rpc('get_public_receipt_bundle', {
    p_token: token,
  })
  assertSupabaseOk(error, 'Could not verify public receipt.')
  return data
}

export async function logReceiptEvent(action, receiptId, description) {
  await supabase.rpc('log_audit_event', {
    p_action: action,
    p_entity_type: 'receipt',
    p_entity_id: receiptId,
    p_description: description,
  })
}
