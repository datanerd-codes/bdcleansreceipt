import { assertSupabaseOk, supabase } from './supabase'

export async function listTransactions() {
  const { data, error } = await supabase
    .from('transactions')
    .select(
      '*, client:clients(id, full_name, phone, email), property:properties(id, title, property_reference, location), assignee:profiles!transactions_assigned_to_fkey(id, full_name), creator:profiles!transactions_created_by_fkey(id, full_name)'
    )
    .eq('is_deleted', false)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
  assertSupabaseOk(error, 'Failed to load transactions.')
  return data || []
}

export async function getTransactionDetail(transactionId) {
  const [txnRes, payRes, recRes] = await Promise.all([
    supabase
      .from('transactions')
      .select(
        '*, client:clients(*), property:properties(*), assignee:profiles!transactions_assigned_to_fkey(id, full_name, email), creator:profiles!transactions_created_by_fkey(id, full_name)'
      )
      .eq('id', transactionId)
      .single(),
    supabase
      .from('payments')
      .select('*, recorder:profiles!payments_recorded_by_fkey(id, full_name)')
      .eq('transaction_id', transactionId)
      .order('created_at', { ascending: false }),
    supabase
      .from('receipts')
      .select('*')
      .eq('transaction_id', transactionId)
      .order('issued_at', { ascending: false }),
  ])

  assertSupabaseOk(txnRes.error, 'Transaction not found.')
  assertSupabaseOk(payRes.error, 'Failed to load transaction payments.')
  assertSupabaseOk(recRes.error, 'Failed to load transaction receipts.')

  return {
    transaction: txnRes.data,
    payments: payRes.data || [],
    receipts: recRes.data || [],
  }
}

export async function createTransactionWithDeposit(payload) {
  const { data, error } = await supabase.rpc('create_transaction_with_deposit', {
    p_client_id: payload.client_id,
    p_property_id: payload.property_id || null,
    p_transaction_type: payload.transaction_type,
    p_total_amount: Number(payload.total_amount),
    p_initial_deposit: Number(payload.initial_deposit || 0),
    p_payment_method: payload.payment_method || 'Bank Transfer',
    p_transaction_date: payload.transaction_date,
    p_due_date: payload.due_date || null,
    p_assigned_to: payload.assigned_to || null,
    p_notes: payload.notes || null,
    p_issue_receipt: payload.issue_receipt !== false,
  })
  assertSupabaseOk(error, 'Could not create transaction.')
  return data
}

export async function updateTransaction(transactionId, payload) {
  const { data, error } = await supabase
    .from('transactions')
    .update({
      transaction_type: payload.transaction_type,
      property_id: payload.property_id || null,
      total_amount: Number(payload.total_amount),
      transaction_status: payload.transaction_status,
      assigned_to: payload.assigned_to || null,
      transaction_date: payload.transaction_date,
      due_date: payload.due_date || null,
      notes: payload.notes?.trim() || null,
    })
    .eq('id', transactionId)
    .select()
    .single()

  assertSupabaseOk(error, 'Could not update transaction.')

  await supabase.rpc('log_audit_event', {
    p_action: 'transaction_updated',
    p_entity_type: 'transaction',
    p_entity_id: data.id,
    p_description: `Updated transaction ${data.transaction_reference} (${data.transaction_status})`,
  })

  return data
}

export async function softDeleteTransaction(transactionId, reason) {
  const { error } = await supabase.rpc('soft_delete_transaction', {
    p_transaction_id: transactionId,
    p_reason: reason || 'Archived by owner',
  })
  assertSupabaseOk(error, 'Could not delete transaction.')
}
