import { assertSupabaseOk, supabase } from './supabase'

export async function listClients({ includeArchived = false } = {}) {
  let query = supabase
    .from('clients')
    .select('*, creator:profiles!clients_created_by_fkey(id, full_name)')
    .order('created_at', { ascending: false })

  if (!includeArchived) {
    query = query.eq('is_archived', false)
  }

  const { data, error } = await query
  assertSupabaseOk(error, 'Failed to load clients.')
  return data || []
}

export async function getClientProfileBundle(clientId) {
  const [clientRes, txnRes, recRes] = await Promise.all([
    supabase
      .from('clients')
      .select('*, creator:profiles!clients_created_by_fkey(id, full_name)')
      .eq('id', clientId)
      .single(),
    supabase
      .from('transactions')
      .select('*, property:properties(id, title, property_reference, location), assignee:profiles!transactions_assigned_to_fkey(id, full_name)')
      .eq('client_id', clientId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false }),
    supabase
      .from('receipts')
      .select('*, transaction:transactions(id, transaction_reference, transaction_type)')
      .eq('client_id', clientId)
      .order('issued_at', { ascending: false }),
  ])

  assertSupabaseOk(clientRes.error, 'Client not found.')
  assertSupabaseOk(txnRes.error, 'Failed to load client transactions.')
  assertSupabaseOk(recRes.error, 'Failed to load client receipts.')

  const txnIds = (txnRes.data || []).map((t) => t.id)
  let payments = []
  if (txnIds.length > 0) {
    const payRes = await supabase
      .from('payments')
      .select('*, recorder:profiles!payments_recorded_by_fkey(id, full_name), transaction:transactions(id, transaction_reference)')
      .in('transaction_id', txnIds)
      .order('payment_date', { ascending: false })
    assertSupabaseOk(payRes.error, 'Failed to load client payment history.')
    payments = payRes.data || []
  }

  return {
    client: clientRes.data,
    transactions: txnRes.data || [],
    payments,
    receipts: recRes.data || [],
  }
}

export async function createClient(payload) {
  const cleanPhone = payload.phone?.trim()
  const cleanEmail = payload.email?.trim().toLowerCase() || null

  // Proactive friendly duplicate check before DB constraint
  const normalizedPhone = (cleanPhone || '').replace(/[^0-9+]/g, '')
  if (normalizedPhone) {
    const { data: existingClients } = await supabase
      .from('clients')
      .select('id, full_name, phone, email')
      .eq('is_archived', false)
    const dupPhone = (existingClients || []).find(
      (c) => (c.phone || '').replace(/[^0-9+]/g, '') === normalizedPhone
    )
    if (dupPhone) {
      throw new Error(`A client with phone number ${cleanPhone} already exists (${dupPhone.full_name}).`)
    }
    if (cleanEmail) {
      const dupEmail = (existingClients || []).find((c) => c.email?.toLowerCase() === cleanEmail)
      if (dupEmail) {
        throw new Error(`A client with email ${cleanEmail} already exists (${dupEmail.full_name}).`)
      }
    }
  }

  const { data, error } = await supabase
    .from('clients')
    .insert({
      full_name: payload.full_name.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      address: payload.address?.trim() || null,
      identification_type: payload.identification_type || null,
      identification_number: payload.identification_number?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('A client with this phone number or email address already exists.')
    }
    assertSupabaseOk(error, 'Could not register client.')
  }

  await supabase.rpc('log_audit_event', {
    p_action: 'client_created',
    p_entity_type: 'client',
    p_entity_id: data.id,
    p_description: `Registered client ${data.full_name}`,
    p_metadata: { phone: data.phone, email: data.email },
  })

  return data
}

export async function updateClient(clientId, payload) {
  const { data, error } = await supabase
    .from('clients')
    .update({
      full_name: payload.full_name.trim(),
      phone: payload.phone.trim(),
      email: payload.email?.trim().toLowerCase() || null,
      address: payload.address?.trim() || null,
      identification_type: payload.identification_type || null,
      identification_number: payload.identification_number?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
    .eq('id', clientId)
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Another active client already uses this phone number or email.')
    }
    assertSupabaseOk(error, 'Could not update client details.')
  }

  await supabase.rpc('log_audit_event', {
    p_action: 'client_updated',
    p_entity_type: 'client',
    p_entity_id: data.id,
    p_description: `Updated client ${data.full_name}`,
  })

  return data
}

export async function archiveClient(clientId, clientName) {
  const { error } = await supabase
    .from('clients')
    .update({ is_archived: true })
    .eq('id', clientId)
  assertSupabaseOk(error, 'Could not archive client.')

  await supabase.rpc('log_audit_event', {
    p_action: 'client_archived',
    p_entity_type: 'client',
    p_entity_id: clientId,
    p_description: `Archived client ${clientName || clientId}`,
  })
}
