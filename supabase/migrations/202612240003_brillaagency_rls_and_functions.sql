-- 202612240003_brillaagency_rls_and_functions.sql
-- BrillaAgency Security, Row Level Security (RLS), Atomic Financial RPCs, and Provisioning

-- ============================================================================
-- 1. SECURITY HELPER FUNCTIONS (SECURITY DEFINER, non-recursive)
-- ============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.status = 'active'
  limit 1;
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
      and p.role in ('OWNER', 'ADMIN', 'STAFF')
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_user_role() = 'OWNER';
$$;

create or replace function public.is_admin_or_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_user_role() in ('OWNER', 'ADMIN');
$$;

create or replace function public.can_record_payment()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
      and (
        p.role in ('OWNER', 'ADMIN')
        or (
          p.role = 'STAFF'
          and coalesce((p.permissions ->> 'can_record_payments')::boolean, true) = true
        )
      )
  );
$$;

create or replace function public.can_access_transaction(p_transaction_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.transactions t
    where t.id = p_transaction_id
      and (
        public.is_admin_or_owner()
        or (
          public.is_active_staff()
          and not t.is_deleted
          and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
        )
      )
  );
$$;

revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;
revoke all on function public.is_active_staff() from public, anon;
grant execute on function public.is_active_staff() to authenticated;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;
revoke all on function public.is_admin_or_owner() from public, anon;
grant execute on function public.is_admin_or_owner() to authenticated;
revoke all on function public.can_record_payment() from public, anon;
grant execute on function public.can_record_payment() to authenticated;
revoke all on function public.can_access_transaction(uuid) from public, anon;
grant execute on function public.can_access_transaction(uuid) to authenticated;

-- ============================================================================
-- 2. INTERNAL AUDIT LOGGING & ATOMIC NUMBERING HELPERS
-- ============================================================================

create or replace function public._log_activity(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_description text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_role text;
begin
  select p.full_name, p.role
  into v_name, v_role
  from public.profiles p
  where p.id = auth.uid();

  insert into public.activity_logs (
    user_id, user_name, user_role, action, entity_type, entity_id, description, metadata
  ) values (
    auth.uid(),
    coalesce(v_name, 'System'),
    coalesce(v_role, 'SYSTEM'),
    p_action,
    p_entity_type,
    p_entity_id,
    p_description,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public._log_activity(text, text, uuid, text, jsonb) from public, anon, authenticated;

create or replace function public._next_document_number(
  p_doc_type text,
  p_prefix text,
  p_include_year boolean default true
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int := case when p_include_year then extract(year from current_date)::int else 0 end;
  v_seq bigint;
begin
  insert into public.document_sequences (doc_type, doc_year, last_seq)
  values (p_doc_type, v_year, 1)
  on conflict (doc_type, doc_year)
  do update set last_seq = public.document_sequences.last_seq + 1
  returning last_seq into v_seq;

  if p_include_year then
    return p_prefix || '-' || v_year::text || '-' || lpad(v_seq::text, 4, '0');
  else
    return p_prefix || '-' || lpad(v_seq::text, 4, '0');
  end if;
end;
$$;

revoke all on function public._next_document_number(text, text, boolean) from public, anon, authenticated;

-- ============================================================================
-- 3. INTEGRITY TRIGGERS
-- ============================================================================

-- Auto-assign property reference if omitted
create or replace function public.trg_properties_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin_or_owner() then
    raise exception 'Only Owner or Admin can add properties';
  end if;
  if new.property_reference is null or length(trim(new.property_reference)) = 0 then
    new.property_reference := public._next_document_number('property', 'BA-PROP', false);
  else
    new.property_reference := upper(trim(new.property_reference));
  end if;
  new.created_by := auth.uid();
  return new;
end;
$$;

create trigger properties_before_insert
  before insert on public.properties
  for each row execute function public.trg_properties_before_insert();

create or replace function public.trg_clients_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_staff() then
    raise exception 'Active BrillaAgency staff account required';
  end if;
  new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
  new.created_by := auth.uid();
  return new;
end;
$$;

create trigger clients_before_insert
  before insert on public.clients
  for each row execute function public.trg_clients_before_insert();

create or replace function public.trg_clients_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
  new.created_by := old.created_by;
  return new;
end;
$$;

create trigger clients_before_update
  before update on public.clients
  for each row execute function public.trg_clients_before_update();

-- Protect calculated financial fields on transactions from direct manipulation
create or replace function public.trg_transactions_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.transaction_reference is null or length(trim(new.transaction_reference)) = 0 then
      new.transaction_reference := public._next_document_number('transaction', 'BA-TXN', true);
    end if;
    new.amount_paid := 0;
    new.payment_status := 'Unpaid';
    new.created_by := auth.uid();
    if new.assigned_to is null then
      new.assigned_to := auth.uid();
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Only internal RPCs (with session config flag) can alter amount_paid, payment_status, or is_deleted
    if current_setting('brilla.internal_financial_op', true) is distinct from 'on' then
      if new.amount_paid is distinct from old.amount_paid then
        raise exception 'Calculated amount_paid cannot be modified manually';
      end if;
      if new.payment_status is distinct from old.payment_status and new.payment_status <> 'Overdue' then
        raise exception 'Payment status is calculated automatically from payment records';
      end if;
      if new.is_deleted is distinct from old.is_deleted then
        raise exception 'Use the authorized delete function to archive transactions';
      end if;
      if new.total_amount < old.amount_paid then
        raise exception 'Total agreed amount cannot be less than total payments already received (%)', old.amount_paid;
      end if;
    end if;
    new.transaction_reference := old.transaction_reference;
    new.created_by := old.created_by;
    return new;
  end if;

  return new;
end;
$$;

create trigger transactions_guard
  before insert or update on public.transactions
  for each row execute function public.trg_transactions_guard();

-- Protect receipts from immutable field edits
create or replace function public.trg_receipts_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('brilla.internal_financial_op', true) is distinct from 'on' then
    if new.receipt_number is distinct from old.receipt_number
       or new.payment_id is distinct from old.payment_id
       or new.transaction_id is distinct from old.transaction_id
       or new.client_id is distinct from old.client_id
       or new.amount is distinct from old.amount
       or new.outstanding_balance_after is distinct from old.outstanding_balance_after
       or new.payment_method is distinct from old.payment_method
       or new.payment_description is distinct from old.payment_description
       or new.issued_by is distinct from old.issued_by
       or new.issued_by_name is distinct from old.issued_by_name
       or new.issued_at is distinct from old.issued_at
       or new.receipt_status is distinct from old.receipt_status
       or new.void_reason is distinct from old.void_reason then
      raise exception 'Receipt financial records are immutable';
    end if;
  end if;
  return new;
end;
$$;

create trigger receipts_guard
  before update on public.receipts
  for each row execute function public.trg_receipts_guard();

-- ============================================================================
-- 4. RECALCULATE TRANSACTION TOTALS & FINANCIAL RPCs
-- ============================================================================

create or replace function public._recalculate_transaction(p_transaction_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_txn public.transactions%rowtype;
  v_paid numeric(14,2);
  v_next_payment_status text;
  v_next_txn_status text;
begin
  select * into v_txn
  from public.transactions
  where id = p_transaction_id
  for update;

  if v_txn.id is null then
    raise exception 'Transaction not found';
  end if;

  select coalesce(sum(p.amount), 0)
  into v_paid
  from public.payments p
  where p.transaction_id = p_transaction_id
    and p.status = 'completed';

  if v_paid >= v_txn.total_amount then
    v_next_payment_status := 'Fully Paid';
  elsif v_paid > 0 then
    if v_txn.due_date is not null and v_txn.due_date < current_date then
      v_next_payment_status := 'Overdue';
    else
      v_next_payment_status := 'Partially Paid';
    end if;
  else
    if v_txn.due_date is not null and v_txn.due_date < current_date then
      v_next_payment_status := 'Overdue';
    else
      v_next_payment_status := 'Unpaid';
    end if;
  end if;

  v_next_txn_status := v_txn.transaction_status;
  if v_txn.transaction_status <> 'Cancelled' then
    if v_paid >= v_txn.total_amount then
      v_next_txn_status := 'Completed';
    elsif v_paid > 0 and v_txn.transaction_status = 'Pending' then
      v_next_txn_status := 'Active';
    end if;
  end if;

  perform set_config('brilla.internal_financial_op', 'on', true);

  update public.transactions
  set amount_paid = v_paid,
      payment_status = v_next_payment_status,
      transaction_status = v_next_txn_status
  where id = p_transaction_id
  returning * into v_txn;

  return v_txn;
end;
$$;

revoke all on function public._recalculate_transaction(uuid) from public, anon, authenticated;

-- Record a payment and atomically generate its receipt
create or replace function public.record_payment(
  p_transaction_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_date date default current_date,
  p_description text default 'Payment received',
  p_notes text default null,
  p_generate_receipt boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.profiles%rowtype;
  v_txn public.transactions%rowtype;
  v_remaining numeric(14,2);
  v_pay_ref text;
  v_payment public.payments%rowtype;
  v_receipt public.receipts%rowtype;
  v_rec_num text;
  v_clean_desc text := trim(coalesce(p_description, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_actor
  from public.profiles
  where id = auth.uid()
    and status = 'active';

  if v_actor.id is null then
    raise exception 'Active BrillaAgency staff profile required';
  end if;

  if not public.can_record_payment() then
    raise exception 'You are not authorised to record payments';
  end if;

  if not public.can_access_transaction(p_transaction_id) then
    raise exception 'You do not have access to this transaction';
  end if;

  select * into v_txn
  from public.transactions
  where id = p_transaction_id
    and not is_deleted
  for update;

  if v_txn.id is null then
    raise exception 'Transaction not found or archived';
  end if;

  if v_txn.transaction_status = 'Cancelled' then
    raise exception 'Cannot record payment for a cancelled transaction';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  v_remaining := greatest(v_txn.total_amount - v_txn.amount_paid, 0);
  if v_remaining <= 0 then
    raise exception 'This transaction is already fully paid';
  end if;

  if p_amount > v_remaining then
    raise exception 'Payment amount (%) exceeds outstanding balance (%)', p_amount, v_remaining;
  end if;

  if p_payment_method not in ('Cash', 'Mobile Money', 'Bank Transfer', 'Cheque', 'Other') then
    raise exception 'Unsupported payment method';
  end if;

  if v_clean_desc = '' then
    v_clean_desc := 'Payment for ' || v_txn.transaction_reference;
  end if;

  v_pay_ref := public._next_document_number('payment', 'BA-PAY', true);

  insert into public.payments (
    payment_reference,
    transaction_id,
    amount,
    payment_method,
    payment_date,
    description,
    recorded_by,
    status,
    notes
  ) values (
    v_pay_ref,
    p_transaction_id,
    round(p_amount, 2),
    p_payment_method,
    coalesce(p_payment_date, current_date),
    v_clean_desc,
    auth.uid(),
    'completed',
    nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_payment;

  v_txn := public._recalculate_transaction(p_transaction_id);

  if coalesce(p_generate_receipt, true) then
    v_rec_num := public._next_document_number('receipt', 'BA-REC', true);

    insert into public.receipts (
      receipt_number,
      payment_id,
      transaction_id,
      client_id,
      amount,
      outstanding_balance_after,
      payment_method,
      payment_description,
      issued_by,
      issued_by_name,
      issued_at,
      receipt_status
    ) values (
      v_rec_num,
      v_payment.id,
      v_txn.id,
      v_txn.client_id,
      v_payment.amount,
      v_txn.outstanding_balance,
      v_payment.payment_method,
      v_payment.description,
      auth.uid(),
      v_actor.full_name,
      now(),
      'issued'
    )
    returning * into v_receipt;

    perform public._log_activity(
      'receipt_issued',
      'receipt',
      v_receipt.id,
      'Issued receipt ' || v_receipt.receipt_number || ' for ' || v_txn.transaction_reference,
      jsonb_build_object('amount', v_payment.amount, 'payment_id', v_payment.id)
    );
  end if;

  perform public._log_activity(
    'payment_recorded',
    'payment',
    v_payment.id,
    'Recorded payment ' || v_payment.payment_reference || ' (' || v_payment.payment_method || ') for ' || v_txn.transaction_reference,
    jsonb_build_object('amount', v_payment.amount, 'transaction_id', v_txn.id, 'receipt_number', v_receipt.receipt_number)
  );

  return jsonb_build_object(
    'payment', row_to_json(v_payment)::jsonb,
    'receipt', case when v_receipt.id is not null then row_to_json(v_receipt)::jsonb else null end,
    'transaction', row_to_json(v_txn)::jsonb
  );
end;
$$;

revoke all on function public.record_payment(uuid, numeric, text, date, text, text, boolean) from public, anon;
grant execute on function public.record_payment(uuid, numeric, text, date, text, text, boolean) to authenticated;

-- Issue receipt for an existing completed payment that doesn't have one yet
create or replace function public.generate_receipt_for_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.profiles%rowtype;
  v_payment public.payments%rowtype;
  v_txn public.transactions%rowtype;
  v_existing public.receipts%rowtype;
  v_rec_num text;
  v_receipt public.receipts%rowtype;
begin
  select * into v_actor from public.profiles where id = auth.uid() and status = 'active';
  if v_actor.id is null then
    raise exception 'Active BrillaAgency staff profile required';
  end if;

  select * into v_payment from public.payments where id = p_payment_id;
  if v_payment.id is null then
    raise exception 'Payment record not found';
  end if;

  if v_payment.status <> 'completed' then
    raise exception 'Receipts can only be generated for completed payments';
  end if;

  if not public.can_access_transaction(v_payment.transaction_id) then
    raise exception 'Access denied';
  end if;

  select * into v_existing from public.receipts where payment_id = p_payment_id;
  if v_existing.id is not null then
    return jsonb_build_object('receipt', row_to_json(v_existing)::jsonb);
  end if;

  select * into v_txn from public.transactions where id = v_payment.transaction_id;
  v_rec_num := public._next_document_number('receipt', 'BA-REC', true);

  insert into public.receipts (
    receipt_number,
    payment_id,
    transaction_id,
    client_id,
    amount,
    outstanding_balance_after,
    payment_method,
    payment_description,
    issued_by,
    issued_by_name,
    issued_at,
    receipt_status
  ) values (
    v_rec_num,
    v_payment.id,
    v_txn.id,
    v_txn.client_id,
    v_payment.amount,
    v_txn.outstanding_balance,
    v_payment.payment_method,
    v_payment.description,
    auth.uid(),
    v_actor.full_name,
    now(),
    'issued'
  )
  returning * into v_receipt;

  perform public._log_activity(
    'receipt_issued',
    'receipt',
    v_receipt.id,
    'Issued receipt ' || v_receipt.receipt_number || ' for payment ' || v_payment.payment_reference,
    jsonb_build_object('amount', v_payment.amount, 'payment_id', v_payment.id)
  );

  return jsonb_build_object('receipt', row_to_json(v_receipt)::jsonb);
end;
$$;

revoke all on function public.generate_receipt_for_payment(uuid) from public, anon;
grant execute on function public.generate_receipt_for_payment(uuid) to authenticated;

-- Create transaction (and optionally record initial deposit atomically)
create or replace function public.create_transaction_with_deposit(
  p_client_id uuid,
  p_property_id uuid,
  p_transaction_type text,
  p_total_amount numeric,
  p_initial_deposit numeric default 0,
  p_payment_method text default 'Bank Transfer',
  p_transaction_date date default current_date,
  p_due_date date default null,
  p_assigned_to uuid default null,
  p_notes text default null,
  p_issue_receipt boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.profiles%rowtype;
  v_txn public.transactions%rowtype;
  v_payment_res jsonb := null;
  v_deposit numeric(14,2) := round(coalesce(p_initial_deposit, 0), 2);
  v_total numeric(14,2) := round(coalesce(p_total_amount, 0), 2);
  v_assignee uuid;
begin
  select * into v_actor from public.profiles where id = auth.uid() and status = 'active';
  if v_actor.id is null then
    raise exception 'Active BrillaAgency staff profile required';
  end if;

  if v_total <= 0 then
    raise exception 'Total agreed amount must be greater than zero';
  end if;

  if v_deposit < 0 or v_deposit > v_total then
    raise exception 'Initial deposit must be between 0 and total agreed amount';
  end if;

  if v_deposit > 0 and not public.can_record_payment() then
    raise exception 'You are not authorised to record payments for an initial deposit';
  end if;

  if not exists (select 1 from public.clients c where c.id = p_client_id and not c.is_archived) then
    raise exception 'Selected client not found or archived';
  end if;

  if p_property_id is not null and not exists (select 1 from public.properties pr where pr.id = p_property_id and not pr.is_archived) then
    raise exception 'Selected property not found or archived';
  end if;

  v_assignee := case
    when public.is_admin_or_owner() and p_assigned_to is not null then p_assigned_to
    else auth.uid()
  end;

  insert into public.transactions (
    client_id,
    property_id,
    transaction_type,
    total_amount,
    initial_deposit,
    transaction_status,
    assigned_to,
    transaction_date,
    due_date,
    notes
  ) values (
    p_client_id,
    p_property_id,
    p_transaction_type,
    v_total,
    v_deposit,
    case when v_deposit > 0 then 'Active' else 'Pending' end,
    v_assignee,
    coalesce(p_transaction_date, current_date),
    p_due_date,
    nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_txn;

  perform public._log_activity(
    'transaction_created',
    'transaction',
    v_txn.id,
    'Created transaction ' || v_txn.transaction_reference || ' (' || v_txn.transaction_type || ')',
    jsonb_build_object('total_amount', v_txn.total_amount, 'client_id', v_txn.client_id, 'property_id', v_txn.property_id)
  );

  if v_deposit > 0 then
    v_payment_res := public.record_payment(
      v_txn.id,
      v_deposit,
      coalesce(p_payment_method, 'Bank Transfer'),
      coalesce(p_transaction_date, current_date),
      'Initial deposit for ' || v_txn.transaction_reference,
      p_notes,
      p_issue_receipt
    );
    select * into v_txn from public.transactions where id = v_txn.id;
  end if;

  return jsonb_build_object(
    'transaction', row_to_json(v_txn)::jsonb,
    'payment', case when v_payment_res is not null then v_payment_res -> 'payment' else null end,
    'receipt', case when v_payment_res is not null then v_payment_res -> 'receipt' else null end
  );
end;
$$;

revoke all on function public.create_transaction_with_deposit(uuid, uuid, text, numeric, numeric, text, date, date, uuid, text, boolean) from public, anon;
grant execute on function public.create_transaction_with_deposit(uuid, uuid, text, numeric, numeric, text, date, date, uuid, text, boolean) to authenticated;

-- Reverse payment (immutable financial ledger: preserves original payment, voids receipt, recalculates transaction)
create or replace function public.reverse_payment(
  p_payment_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_txn public.transactions%rowtype;
  v_clean_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin_or_owner() then
    raise exception 'Only Owner or Admin can reverse a recorded payment';
  end if;

  if length(v_clean_reason) < 3 then
    raise exception 'Provide a reason for reversing this payment';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if v_payment.id is null then
    raise exception 'Payment not found';
  end if;

  if v_payment.status <> 'completed' then
    raise exception 'Only completed payments can be reversed';
  end if;

  perform set_config('brilla.internal_financial_op', 'on', true);

  update public.payments
  set status = 'reversed',
      reversal_reason = v_clean_reason,
      reversed_by = auth.uid(),
      reversed_at = now()
  where id = p_payment_id
  returning * into v_payment;

  update public.receipts
  set receipt_status = 'voided',
      void_reason = 'Payment reversed: ' || v_clean_reason
  where payment_id = p_payment_id
    and receipt_status = 'issued';

  v_txn := public._recalculate_transaction(v_payment.transaction_id);

  perform public._log_activity(
    'payment_reversed',
    'payment',
    v_payment.id,
    'Reversed payment ' || v_payment.payment_reference || ': ' || v_clean_reason,
    jsonb_build_object('amount', v_payment.amount, 'transaction_id', v_txn.id, 'reason', v_clean_reason)
  );

  return jsonb_build_object(
    'payment', row_to_json(v_payment)::jsonb,
    'transaction', row_to_json(v_txn)::jsonb
  );
end;
$$;

revoke all on function public.reverse_payment(uuid, text) from public, anon;
grant execute on function public.reverse_payment(uuid, text) to authenticated;

-- Soft-delete transaction (Owner only, audit preserved)
create or replace function public.soft_delete_transaction(
  p_transaction_id uuid,
  p_reason text default 'Archived by owner'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_txn public.transactions%rowtype;
  v_active_payments int;
begin
  if not public.is_owner() then
    raise exception 'Only the BrillaAgency Owner can delete transactions';
  end if;

  select * into v_txn from public.transactions where id = p_transaction_id for update;
  if v_txn.id is null then
    raise exception 'Transaction not found';
  end if;

  select count(*)::int into v_active_payments
  from public.payments
  where transaction_id = p_transaction_id
    and status = 'completed';

  if v_active_payments > 0 then
    raise exception 'Reverse active payments before deleting this transaction so financial records remain consistent';
  end if;

  perform set_config('brilla.internal_financial_op', 'on', true);

  update public.transactions
  set is_deleted = true,
      deleted_at = now(),
      deleted_by = auth.uid(),
      deletion_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_transaction_id;

  perform public._log_activity(
    'transaction_deleted',
    'transaction',
    p_transaction_id,
    'Archived transaction ' || v_txn.transaction_reference || ' (' || coalesce(nullif(trim(p_reason), ''), 'Owner action') || ')',
    jsonb_build_object('transaction_reference', v_txn.transaction_reference, 'total_amount', v_txn.total_amount)
  );
end;
$$;

revoke all on function public.soft_delete_transaction(uuid, text) from public, anon;
grant execute on function public.soft_delete_transaction(uuid, text) to authenticated;

-- Update own profile safely (cannot change role, status, or permissions)
create or replace function public.update_own_profile(
  p_full_name text,
  p_phone text default null,
  p_avatar_url text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_name text := trim(coalesce(p_full_name, ''));
  v_profile public.profiles%rowtype;
begin
  if not public.is_active_staff() then
    raise exception 'Active profile required';
  end if;
  if length(v_clean_name) < 2 then
    raise exception 'Enter a valid full name';
  end if;

  update public.profiles
  set full_name = v_clean_name,
      phone = nullif(trim(coalesce(p_phone, '')), ''),
      avatar_url = coalesce(p_avatar_url, avatar_url)
  where id = auth.uid()
  returning * into v_profile;

  perform public._log_activity(
    'profile_updated',
    'profile',
    v_profile.id,
    'Updated personal profile details',
    '{}'::jsonb
  );

  return v_profile;
end;
$$;

revoke all on function public.update_own_profile(text, text, text) from public, anon;
grant execute on function public.update_own_profile(text, text, text) to authenticated;

-- Public verified receipt lookup (optional share link)
create or replace function public.get_public_receipt_bundle(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'receipt', jsonb_build_object(
      'receipt_number', r.receipt_number,
      'amount', r.amount,
      'outstanding_balance_after', r.outstanding_balance_after,
      'payment_method', r.payment_method,
      'payment_description', r.payment_description,
      'issued_by_name', r.issued_by_name,
      'issued_at', r.issued_at,
      'receipt_status', r.receipt_status,
      'client_name', c.full_name,
      'client_phone', c.phone,
      'client_email', c.email,
      'client_address', c.address,
      'transaction_reference', t.transaction_reference,
      'transaction_type', t.transaction_type,
      'total_amount', t.total_amount,
      'amount_paid', t.amount_paid,
      'property_title', pr.title,
      'property_reference', pr.property_reference,
      'property_location', pr.location
    ),
    'company', (
      select jsonb_build_object(
        'company_name', s.company_name,
        'logo_url', s.logo_url,
        'email', s.email,
        'phone', s.phone,
        'address', s.address,
        'website', s.website,
        'registration_number', s.registration_number,
        'currency', s.currency,
        'brand_color', s.brand_color,
        'accent_color', s.accent_color,
        'receipt_footer', s.receipt_footer,
        'signature_url', s.signature_url,
        'signatory_name', s.signatory_name,
        'signatory_title', s.signatory_title,
        'watermark_opacity', s.watermark_opacity
      )
      from public.company_settings s
      limit 1
    )
  )
  from public.receipts r
  join public.transactions t on t.id = r.transaction_id
  join public.clients c on c.id = r.client_id
  left join public.properties pr on pr.id = t.property_id
  where r.public_token = p_token
    and r.is_public = true
  limit 1;
$$;

revoke all on function public.get_public_receipt_bundle(text) from public;
grant execute on function public.get_public_receipt_bundle(text) to anon, authenticated;

-- Log client-side audit actions (e.g., report export, receipt PDF download/print)
create or replace function public.log_audit_event(
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_description text default '',
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_staff() then
    raise exception 'Active staff required';
  end if;
  perform public._log_activity(p_action, p_entity_type, p_entity_id, p_description, p_metadata);
end;
$$;

revoke all on function public.log_audit_event(text, text, uuid, text, jsonb) from public, anon;
grant execute on function public.log_audit_event(text, text, uuid, text, jsonb) to authenticated;

-- Administrative Owner Provisioning Function (SQL Editor / service_role ONLY)
create or replace function public.provision_owner(
  p_email text,
  p_full_name text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user record;
  v_name text;
begin
  if v_email = '' then
    raise exception 'Owner email is required';
  end if;

  select u.id, lower(u.email) as email, u.raw_user_meta_data
  into v_user
  from auth.users u
  where lower(u.email) = v_email
  limit 1;

  if v_user.id is null then
    raise exception 'No Supabase Auth user found for %. Create the user in Authentication -> Users first.', v_email;
  end if;

  v_name := coalesce(
    nullif(trim(coalesce(p_full_name, '')), ''),
    nullif(trim(coalesce(v_user.raw_user_meta_data ->> 'full_name', '')), ''),
    'BrillaAgency Owner'
  );

  insert into public.profiles (id, full_name, email, phone, role, status, joined_at, permissions)
  values (
    v_user.id,
    v_name,
    v_user.email,
    nullif(trim(coalesce(p_phone, '')), ''),
    'OWNER',
    'active',
    now(),
    '{"can_record_payments":true,"can_view_reports":true,"can_manage_properties":true}'::jsonb
  )
  on conflict (id) do update
  set role = 'OWNER',
      status = 'active',
      full_name = coalesce(nullif(trim(coalesce(p_full_name, '')), ''), public.profiles.full_name),
      phone = coalesce(nullif(trim(coalesce(p_phone, '')), ''), public.profiles.phone),
      joined_at = coalesce(public.profiles.joined_at, now()),
      permissions = '{"can_record_payments":true,"can_view_reports":true,"can_manage_properties":true}'::jsonb;

  insert into public.activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, description)
  values (v_user.id, v_name, 'OWNER', 'owner_provisioned', 'profile', v_user.id, 'Provisioned BrillaAgency Owner account for ' || v_user.email);

  return v_user.id;
end;
$$;

revoke all on function public.provision_owner(text, text, text) from public, anon, authenticated;

-- ============================================================================
-- 5. ENABLE RLS & DEFINE TABLE POLICIES
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.properties enable row level security;
alter table public.transactions enable row level security;
alter table public.payments enable row level security;
alter table public.receipts enable row level security;
alter table public.company_settings enable row level security;
alter table public.activity_logs enable row level security;
alter table public.staff_invitations enable row level security;
alter table public.document_sequences enable row level security;

-- PROFILES
create policy "staff reads own or active directory" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_active_staff());

-- CLIENTS
create policy "active staff reads clients" on public.clients
  for select to authenticated
  using (public.is_active_staff());

create policy "active staff creates clients" on public.clients
  for insert to authenticated
  with check (public.is_active_staff());

create policy "admin owner or creator updates clients" on public.clients
  for update to authenticated
  using (
    public.is_admin_or_owner()
    or (public.is_active_staff() and created_by = auth.uid())
  )
  with check (
    public.is_admin_or_owner()
    or (public.is_active_staff() and created_by = auth.uid())
  );

-- PROPERTIES
create policy "staff views assigned or admin views all properties" on public.properties
  for select to authenticated
  using (
    public.is_admin_or_owner()
    or (
      public.is_active_staff()
      and not is_archived
      and (
        assigned_staff_id = auth.uid()
        or created_by = auth.uid()
        or exists (
          select 1 from public.transactions t
          where t.property_id = properties.id
            and not t.is_deleted
            and (t.assigned_to = auth.uid() or t.created_by = auth.uid())
        )
      )
    )
  );

create policy "admin or owner creates properties" on public.properties
  for insert to authenticated
  with check (public.is_admin_or_owner());

create policy "admin or owner updates properties" on public.properties
  for update to authenticated
  using (public.is_admin_or_owner())
  with check (public.is_admin_or_owner());

-- TRANSACTIONS
create policy "staff reads permitted transactions" on public.transactions
  for select to authenticated
  using (
    public.is_admin_or_owner()
    or (
      public.is_active_staff()
      and not is_deleted
      and (assigned_to = auth.uid() or created_by = auth.uid())
    )
  );

create policy "active staff creates transactions" on public.transactions
  for insert to authenticated
  with check (public.is_active_staff());

create policy "admin or owner updates transactions" on public.transactions
  for update to authenticated
  using (public.is_admin_or_owner() and not is_deleted)
  with check (public.is_admin_or_owner());

-- PAYMENTS (reads scoped to accessible transactions; inserts via RPC)
create policy "staff reads permitted payments" on public.payments
  for select to authenticated
  using (public.can_access_transaction(transaction_id));

-- RECEIPTS (reads scoped to accessible transactions; sharing toggle only)
create policy "staff reads permitted receipts" on public.receipts
  for select to authenticated
  using (public.can_access_transaction(transaction_id));

create policy "staff toggles receipt sharing" on public.receipts
  for update to authenticated
  using (public.can_access_transaction(transaction_id))
  with check (public.can_access_transaction(transaction_id));

-- COMPANY SETTINGS
create policy "active staff reads company settings" on public.company_settings
  for select to authenticated
  using (public.is_active_staff());

create policy "owner updates company settings" on public.company_settings
  for update to authenticated
  using (public.is_owner())
  with check (public.is_owner());

create policy "owner inserts company settings" on public.company_settings
  for insert to authenticated
  with check (public.is_owner());

-- ACTIVITY LOGS (immutable)
create policy "admin or owner reads all activity logs" on public.activity_logs
  for select to authenticated
  using (public.is_admin_or_owner() or (public.is_active_staff() and user_id = auth.uid()));

-- STAFF INVITATIONS (Owner only)
create policy "owner manages staff invitations" on public.staff_invitations
  for all to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- ============================================================================
-- 6. PRIVILEGE GRANTS (Defense in Depth)
-- ============================================================================

revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update on public.clients to authenticated;
grant select, insert, update on public.properties to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select on public.payments to authenticated;
grant select on public.receipts to authenticated;
grant update (is_public, public_token) on public.receipts to authenticated;
grant select, insert, update on public.company_settings to authenticated;
grant select on public.activity_logs to authenticated;
grant select, insert, update, delete on public.staff_invitations to authenticated;

-- Storage RLS policies
drop policy if exists "public read company assets" on storage.objects;
create policy "public read company assets" on storage.objects
  for select to public
  using (bucket_id in ('company-assets', 'property-images'));

drop policy if exists "owner manages branding assets" on storage.objects;
create policy "owner manages branding assets" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'company-assets'
    and (
      (storage.foldername(name))[1] = 'branding' and public.is_owner()
      or (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text and public.is_active_staff()
    )
  )
  with check (
    bucket_id = 'company-assets'
    and (
      (storage.foldername(name))[1] = 'branding' and public.is_owner()
      or (storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text and public.is_active_staff()
    )
  );

drop policy if exists "admin or owner manages property images" on storage.objects;
create policy "admin or owner manages property images" on storage.objects
  for all to authenticated
  using (bucket_id = 'property-images' and public.is_admin_or_owner())
  with check (bucket_id = 'property-images' and public.is_admin_or_owner());
