import { assertSupabaseOk, supabase } from './supabase'

export async function listProperties({ includeArchived = false } = {}) {
  let query = supabase
    .from('properties')
    .select('*, assigned_staff:profiles!properties_assigned_staff_id_fkey(id, full_name), creator:profiles!properties_created_by_fkey(id, full_name)')
    .order('created_at', { ascending: false })

  if (!includeArchived) {
    query = query.eq('is_archived', false)
  }

  const { data, error } = await query
  assertSupabaseOk(error, 'Failed to load properties.')
  return data || []
}

export async function getPropertyTransactions(propertyId) {
  const { data, error } = await supabase
    .from('transactions')
    .select('*, client:clients(id, full_name, phone), assignee:profiles!transactions_assigned_to_fkey(id, full_name)')
    .eq('property_id', propertyId)
    .eq('is_deleted', false)
    .order('created_at', { ascending: false })
  assertSupabaseOk(error, 'Failed to load property transactions.')
  return data || []
}

export async function createProperty(payload) {
  const { data, error } = await supabase
    .from('properties')
    .insert({
      property_reference: payload.property_reference?.trim() || null,
      title: payload.title.trim(),
      property_type: payload.property_type,
      location: payload.location.trim(),
      description: payload.description?.trim() || null,
      price: Number(payload.price || 0),
      status: payload.status || 'Available',
      owner_contact_name: payload.owner_contact_name?.trim() || null,
      owner_contact_phone: payload.owner_contact_phone?.trim() || null,
      owner_contact_email: payload.owner_contact_email?.trim() || null,
      images: payload.images || [],
      notes: payload.notes?.trim() || null,
      assigned_staff_id: payload.assigned_staff_id || null,
    })
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('This property reference number already exists.')
    }
    assertSupabaseOk(error, 'Could not add property.')
  }

  await supabase.rpc('log_audit_event', {
    p_action: 'property_created',
    p_entity_type: 'property',
    p_entity_id: data.id,
    p_description: `Added property ${data.property_reference} — ${data.title}`,
    p_metadata: { location: data.location, price: data.price, status: data.status },
  })

  return data
}

export async function updateProperty(propertyId, payload) {
  const { data, error } = await supabase
    .from('properties')
    .update({
      title: payload.title.trim(),
      property_type: payload.property_type,
      location: payload.location.trim(),
      description: payload.description?.trim() || null,
      price: Number(payload.price || 0),
      status: payload.status,
      owner_contact_name: payload.owner_contact_name?.trim() || null,
      owner_contact_phone: payload.owner_contact_phone?.trim() || null,
      owner_contact_email: payload.owner_contact_email?.trim() || null,
      images: payload.images || [],
      notes: payload.notes?.trim() || null,
      assigned_staff_id: payload.assigned_staff_id || null,
    })
    .eq('id', propertyId)
    .select()
    .single()

  assertSupabaseOk(error, 'Could not update property.')

  await supabase.rpc('log_audit_event', {
    p_action: 'property_updated',
    p_entity_type: 'property',
    p_entity_id: data.id,
    p_description: `Updated property ${data.property_reference} — ${data.title} (${data.status})`,
  })

  return data
}

export async function archiveProperty(propertyId, propertyTitle, archived = true) {
  const { error } = await supabase
    .from('properties')
    .update({ is_archived: archived })
    .eq('id', propertyId)
  assertSupabaseOk(error, 'Could not archive property.')

  await supabase.rpc('log_audit_event', {
    p_action: archived ? 'property_archived' : 'property_restored',
    p_entity_type: 'property',
    p_entity_id: propertyId,
    p_description: `${archived ? 'Archived' : 'Restored'} property ${propertyTitle}`,
  })
}

export async function uploadPropertyImage(file) {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `properties/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage
    .from('property-images')
    .upload(path, file, { contentType: file.type })
  assertSupabaseOk(error, 'Failed to upload property image.')

  const { data } = supabase.storage.from('property-images').getPublicUrl(path)
  return {
    url: data.publicUrl,
    path,
    name: file.name,
  }
}
