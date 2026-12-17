-- 202612170001_platform_admin_rpcs.sql
-- Secure server-side PostgreSQL RPCs for the Swift Receipt Platform Admin dashboard.
-- Every RPC enforces active platform_admins membership, role/permission checks,
-- primary Super Admin immutability, and immutable audit logging.

create or replace function public._require_platform_admin(p_perm text default null)
returns public.platform_admins
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_actor
  from public.platform_admins a
  where a.user_id = auth.uid()
    and a.status = 'active';

  if v_actor.user_id is null then
    raise exception 'Platform administrator access required';
  end if;

  if p_perm is not null and v_actor.role <> 'super_admin' then
    if not coalesce((v_actor.permissions ->> p_perm)::boolean, false) then
      raise exception 'Permission denied for action: %', p_perm;
    end if;
  end if;

  return v_actor;
end;
$$;

revoke all on function public._require_platform_admin(text) from public, anon, authenticated;

-- 1. Overview & Analytics
create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_total_orgs int;
  v_active_orgs int;
  v_suspended_orgs int;
  v_new_orgs int;
  v_total_users int;
  v_total_receipts int;
  v_total_volume numeric;
  v_total_collected numeric;
  v_recent jsonb;
  v_series jsonb;
  v_top jsonb;
begin
  v_actor := public._require_platform_admin(null);

  select count(*),
         count(*) filter (where o.status = 'active'),
         count(*) filter (where o.status = 'suspended'),
         count(*) filter (where o.created_at >= now() - interval '30 days')
  into v_total_orgs, v_active_orgs, v_suspended_orgs, v_new_orgs
  from public.organisations o;

  select count(*) into v_total_users from auth.users;

  select count(*),
         coalesce(sum(r.total_amount), 0),
         coalesce(sum(r.amount_paid), 0)
  into v_total_receipts, v_total_volume, v_total_collected
  from public.receipts r;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_recent
  from (
    select o.*,
           coalesce(rc.cnt, 0) as receipt_count,
           coalesce(rc.vol, 0) as total_volume,
           coalesce(mc.cnt, 0) as member_count
    from public.organisations o
    left join (
      select r.organisation_id, count(*)::int as cnt, coalesce(sum(r.total_amount), 0) as vol
      from public.receipts r
      group by r.organisation_id
    ) rc on rc.organisation_id = o.id
    left join (
      select p.organisation_id, count(*)::int as cnt
      from public.profiles p
      where p.status <> 'removed'
      group by p.organisation_id
    ) mc on mc.organisation_id = o.id
    order by o.created_at desc
    limit 6
  ) t;

  select coalesce(jsonb_agg(row_to_json(m) order by m.key), '[]'::jsonb)
  into v_series
  from (
    select to_char(gs.month_start, 'YYYY-MM') as key,
           to_char(gs.month_start, 'Mon') as label,
           (select count(*)::int from public.organisations o where date_trunc('month', o.created_at) = gs.month_start) as organisations,
           (select count(*)::int from public.receipts r where date_trunc('month', r.created_at) = gs.month_start) as receipts,
           (select coalesce(sum(r.total_amount), 0) from public.receipts r where date_trunc('month', r.created_at) = gs.month_start) as volume
    from generate_series(
      date_trunc('month', now()) - interval '5 months',
      date_trunc('month', now()),
      interval '1 month'
    ) as gs(month_start)
  ) m;

  select coalesce(jsonb_agg(row_to_json(tp)), '[]'::jsonb)
  into v_top
  from (
    select o.id,
           o.name,
           o.organisation_type,
           o.status,
           coalesce(rc.cnt, 0) as receipt_count,
           coalesce(rc.vol, 0) as total_volume
    from public.organisations o
    left join (
      select r.organisation_id, count(*)::int as cnt, coalesce(sum(r.total_amount), 0) as vol
      from public.receipts r
      group by r.organisation_id
    ) rc on rc.organisation_id = o.id
    order by receipt_count desc, total_volume desc
    limit 6
  ) tp;

  return jsonb_build_object(
    'stats', jsonb_build_object(
      'totalOrganisations', v_total_orgs,
      'activeOrganisations', v_active_orgs,
      'suspendedOrganisations', v_suspended_orgs,
      'newOrganisationsRecent', v_new_orgs,
      'totalUsers', v_total_users,
      'totalReceipts', v_total_receipts,
      'totalVolume', v_total_volume,
      'totalCollected', v_total_collected
    ),
    'recentOrganisations', v_recent,
    'monthlySeries', v_series,
    'topOrganisations', v_top
  );
end;
$$;

-- 2. List Organisations
create or replace function public.admin_list_organisations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_orgs jsonb;
begin
  v_actor := public._require_platform_admin('view_organisations');

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_orgs
  from (
    select o.*,
           coalesce(rc.cnt, 0) as receipt_count,
           coalesce(rc.vol, 0) as total_volume,
           coalesce(mc.cnt, 0) as member_count
    from public.organisations o
    left join (
      select r.organisation_id, count(*)::int as cnt, coalesce(sum(r.total_amount), 0) as vol
      from public.receipts r
      group by r.organisation_id
    ) rc on rc.organisation_id = o.id
    left join (
      select p.organisation_id, count(*)::int as cnt
      from public.profiles p
      where p.status <> 'removed'
      group by p.organisation_id
    ) mc on mc.organisation_id = o.id
    order by o.created_at desc
  ) t;

  return jsonb_build_object('organisations', v_orgs);
end;
$$;

-- 3. Get Organisation Detail
create or replace function public.admin_get_organisation(p_organisation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_org jsonb;
  v_settings jsonb;
  v_members jsonb;
  v_receipts jsonb;
  v_logs jsonb;
  v_count int;
begin
  v_actor := public._require_platform_admin('view_organisations');

  select row_to_json(o)::jsonb into v_org
  from public.organisations o
  where o.id = p_organisation_id;

  if v_org is null then
    raise exception 'Organisation not found';
  end if;

  select row_to_json(s)::jsonb into v_settings
  from public.business_settings s
  where s.organisation_id = p_organisation_id
  limit 1;

  select coalesce(jsonb_agg(row_to_json(m)), '[]'::jsonb) into v_members
  from (
    select p.id, p.email, p.full_name, p.phone, p.role, p.status, p.created_at, p.joined_at
    from public.profiles p
    where p.organisation_id = p_organisation_id
    order by p.created_at asc
  ) m;

  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb) into v_receipts
  from (
    select rc.id, rc.receipt_number, rc.service_type, rc.total_amount, rc.amount_paid, rc.payment_status, rc.created_at
    from public.receipts rc
    where rc.organisation_id = p_organisation_id
    order by rc.created_at desc
    limit 10
  ) r;

  select count(*)::int into v_count
  from public.receipts rc
  where rc.organisation_id = p_organisation_id;

  select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb) into v_logs
  from (
    select al.*
    from public.platform_activity_logs al
    where al.target_organisation_id = p_organisation_id
    order by al.created_at desc
    limit 25
  ) l;

  return jsonb_build_object(
    'organisation', v_org,
    'settings', v_settings,
    'members', v_members,
    'recentReceipts', v_receipts,
    'receiptCount', v_count,
    'activityLogs', v_logs
  );
end;
$$;

-- 4. Suspend or Reactivate Organisation
create or replace function public.admin_set_organisation_status(
  p_organisation_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_org public.organisations%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  v_actor := public._require_platform_admin('manage_organisations');

  if p_status not in ('active', 'suspended') then
    raise exception 'Invalid organisation status';
  end if;

  select * into v_org from public.organisations where id = p_organisation_id;
  if v_org.id is null then
    raise exception 'Organisation not found';
  end if;

  if p_status = 'suspended' then
    update public.organisations
    set status = 'suspended',
        suspended_reason = coalesce(v_reason, 'Suspended by platform administration'),
        suspended_at = now(),
        suspended_by = v_actor.user_id
    where id = p_organisation_id
    returning * into v_org;
  else
    update public.organisations
    set status = 'active',
        suspended_reason = null,
        suspended_at = null,
        suspended_by = null
    where id = p_organisation_id
    returning * into v_org;
  end if;

  insert into public.platform_activity_logs (
    action, actor_id, actor_email, actor_role, target_organisation_id, target_label, details
  ) values (
    case when p_status = 'suspended' then 'organisation_suspended' else 'organisation_reactivated' end,
    v_actor.user_id,
    v_actor.email,
    v_actor.role,
    p_organisation_id,
    v_org.name,
    case when v_reason is not null then jsonb_build_object('reason', v_reason) else '{}'::jsonb end
  );

  return jsonb_build_object('organisation', row_to_json(v_org)::jsonb);
end;
$$;

-- 5. List Administrators
create or replace function public.admin_list_admins()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_admins jsonb;
begin
  v_actor := public._require_platform_admin(null);

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_admins
  from (
    select a.*,
           ap.email as appointed_by_email,
           coalesce((
             select jsonb_agg(row_to_json(la))
             from (
               select l.id, l.action, l.target_label, l.created_at
               from public.platform_activity_logs l
               where l.actor_id = a.user_id
               order by l.created_at desc
               limit 5
             ) la
           ), '[]'::jsonb) as recent_actions
    from public.platform_admins a
    left join public.platform_admins ap on ap.user_id = a.appointed_by
    order by a.is_primary desc, a.appointed_at desc
  ) t;

  return jsonb_build_object('admins', v_admins);
end;
$$;

-- 6. Appoint Administrator (Super Admin ONLY)
create or replace function public.admin_appoint_admin(
  p_email text,
  p_role text default 'platform_admin',
  p_permissions jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user record;
  v_existing public.platform_admins%rowtype;
  v_perms jsonb;
  v_res public.platform_admins%rowtype;
begin
  v_actor := public._require_platform_admin(null);
  if v_actor.role <> 'super_admin' then
    raise exception 'Only the Super Admin can appoint platform administrators.';
  end if;

  if p_role not in ('platform_admin', 'super_admin') then
    raise exception 'Invalid administrator role';
  end if;

  select u.id, lower(u.email) as email, coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), lower(u.email)) as full_name
  into v_user
  from auth.users u
  where lower(u.email) = v_email
  limit 1;

  if v_user.id is null then
    raise exception 'No registered user found with that email. They must create a Swift Receipt account first.';
  end if;

  select * into v_existing from public.platform_admins where user_id = v_user.id;
  if v_existing.is_primary then
    raise exception 'The primary Super Admin cannot be modified.';
  end if;

  if p_role = 'super_admin' then
    v_perms := '{"view_organisations":true,"manage_organisations":true,"view_users":true,"view_analytics":true,"view_activity_logs":true,"manage_platform_settings":true,"manage_admins":true}'::jsonb;
  else
    v_perms := jsonb_build_object(
      'view_organisations', coalesce((p_permissions->>'view_organisations')::boolean, true),
      'manage_organisations', coalesce((p_permissions->>'manage_organisations')::boolean, true),
      'view_users', coalesce((p_permissions->>'view_users')::boolean, true),
      'view_analytics', coalesce((p_permissions->>'view_analytics')::boolean, true),
      'view_activity_logs', coalesce((p_permissions->>'view_activity_logs')::boolean, true),
      'manage_platform_settings', coalesce((p_permissions->>'manage_platform_settings')::boolean, false)
    );
  end if;

  insert into public.platform_admins (
    user_id, email, full_name, role, status, is_primary, permissions, appointed_by, appointed_at
  ) values (
    v_user.id, v_user.email, v_user.full_name, p_role, 'active', false, v_perms, v_actor.user_id, now()
  )
  on conflict (user_id) do update
  set role = excluded.role,
      status = 'active',
      permissions = excluded.permissions,
      appointed_by = excluded.appointed_by,
      appointed_at = now()
  returning * into v_res;

  insert into public.platform_activity_logs (
    action, actor_id, actor_email, actor_role, target_user_id, target_label, details
  ) values (
    'admin_appointed',
    v_actor.user_id,
    v_actor.email,
    v_actor.role,
    v_user.id,
    v_user.email,
    jsonb_build_object('role', p_role, 'permissions', v_perms)
  );

  return jsonb_build_object('admin', row_to_json(v_res)::jsonb);
end;
$$;

-- 7. Update Administrator (Super Admin ONLY)
create or replace function public.admin_update_admin(
  p_user_id uuid,
  p_status text default null,
  p_role text default null,
  p_permissions jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_target public.platform_admins%rowtype;
  v_next_status text;
  v_next_role text;
  v_next_perms jsonb;
  v_action text;
  v_res public.platform_admins%rowtype;
begin
  v_actor := public._require_platform_admin(null);
  if v_actor.role <> 'super_admin' then
    raise exception 'Only the Super Admin can manage platform administrators.';
  end if;

  if p_user_id = v_actor.user_id then
    raise exception 'You cannot modify your own administrator role or status.';
  end if;

  select * into v_target from public.platform_admins where user_id = p_user_id;
  if v_target.user_id is null then
    raise exception 'Administrator not found';
  end if;

  if v_target.is_primary then
    raise exception 'The primary Super Admin cannot be modified or removed.';
  end if;

  v_next_status := coalesce(nullif(p_status, ''), v_target.status);
  v_next_role := coalesce(nullif(p_role, ''), v_target.role);

  if v_next_status not in ('active', 'suspended', 'revoked') then
    raise exception 'Invalid administrator status';
  end if;
  if v_next_role not in ('platform_admin', 'super_admin') then
    raise exception 'Invalid administrator role';
  end if;

  if v_next_role = 'super_admin' then
    v_next_perms := '{"view_organisations":true,"manage_organisations":true,"view_users":true,"view_analytics":true,"view_activity_logs":true,"manage_platform_settings":true,"manage_admins":true}'::jsonb;
  elsif p_permissions is not null then
    v_next_perms := p_permissions;
  else
    v_next_perms := v_target.permissions;
  end if;

  update public.platform_admins
  set status = v_next_status,
      role = v_next_role,
      permissions = v_next_perms
  where user_id = p_user_id
  returning * into v_res;

  v_action := case
    when v_next_status <> v_target.status and v_next_status = 'suspended' then 'admin_suspended'
    when v_next_status <> v_target.status and v_next_status = 'revoked' then 'admin_revoked'
    when v_next_status <> v_target.status and v_next_status = 'active' then 'admin_reactivated'
    else 'admin_updated'
  end;

  insert into public.platform_activity_logs (
    action, actor_id, actor_email, actor_role, target_user_id, target_label, details
  ) values (
    v_action,
    v_actor.user_id,
    v_actor.email,
    v_actor.role,
    p_user_id,
    v_target.email,
    jsonb_build_object('role', v_next_role, 'status', v_next_status, 'permissions', v_next_perms)
  );

  return jsonb_build_object('admin', row_to_json(v_res)::jsonb);
end;
$$;

-- 8. List Users
create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_users jsonb;
begin
  v_actor := public._require_platform_admin('view_users');

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_users
  from (
    select u.id,
           coalesce(u.email, p.email, '') as email,
           coalesce(nullif(p.full_name, ''), nullif(u.raw_user_meta_data->>'full_name', ''), null) as full_name,
           p.organisation_id,
           o.name as organisation_name,
           o.status as organisation_status,
           p.role as org_role,
           p.status as org_status,
           a.role as admin_role,
           a.status as admin_status,
           coalesce(a.is_primary, false) as is_primary_admin,
           u.created_at,
           u.last_sign_in_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.organisations o on o.id = p.organisation_id
    left join public.platform_admins a on a.user_id = u.id
    order by u.created_at desc
  ) t;

  return jsonb_build_object('users', v_users);
end;
$$;

-- 9. List Activity Logs
create or replace function public.admin_list_logs()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_logs jsonb;
begin
  v_actor := public._require_platform_admin('view_activity_logs');

  select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb)
  into v_logs
  from (
    select *
    from public.platform_activity_logs
    order by created_at desc
    limit 200
  ) l;

  return jsonb_build_object('logs', v_logs);
end;
$$;

-- 10. Get & Update Platform Settings
create or replace function public.admin_get_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_settings public.platform_settings%rowtype;
begin
  v_actor := public._require_platform_admin(null);
  select * into v_settings from public.platform_settings where id = 1;
  return jsonb_build_object('settings', row_to_json(v_settings)::jsonb);
end;
$$;

create or replace function public.admin_update_settings(
  p_platform_name text,
  p_support_email text,
  p_support_phone text,
  p_allow_new_registrations boolean,
  p_maintenance_mode boolean,
  p_default_receipt_footer text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.platform_admins%rowtype;
  v_settings public.platform_settings%rowtype;
begin
  v_actor := public._require_platform_admin('manage_platform_settings');

  update public.platform_settings
  set platform_name = coalesce(nullif(trim(p_platform_name), ''), 'Swift Receipt'),
      support_email = coalesce(nullif(trim(p_support_email), ''), 'support@swiftreceipt.app'),
      support_phone = nullif(trim(coalesce(p_support_phone, '')), ''),
      allow_new_registrations = coalesce(p_allow_new_registrations, true),
      maintenance_mode = coalesce(p_maintenance_mode, false),
      default_receipt_footer = coalesce(nullif(trim(p_default_receipt_footer), ''), 'Thank you for your business.'),
      updated_by = v_actor.user_id
  where id = 1
  returning * into v_settings;

  insert into public.platform_activity_logs (
    action, actor_id, actor_email, actor_role, target_label, details
  ) values (
    'platform_settings_updated',
    v_actor.user_id,
    v_actor.email,
    v_actor.role,
    v_settings.platform_name,
    jsonb_build_object(
      'allow_new_registrations', v_settings.allow_new_registrations,
      'maintenance_mode', v_settings.maintenance_mode
    )
  );

  return jsonb_build_object('settings', row_to_json(v_settings)::jsonb);
end;
$$;

-- Restrict RPCs strictly to authenticated callers (every function immediately checks _require_platform_admin)
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

revoke all on function public.admin_list_organisations() from public, anon;
grant execute on function public.admin_list_organisations() to authenticated;

revoke all on function public.admin_get_organisation(uuid) from public, anon;
grant execute on function public.admin_get_organisation(uuid) to authenticated;

revoke all on function public.admin_set_organisation_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_organisation_status(uuid, text, text) to authenticated;

revoke all on function public.admin_list_admins() from public, anon;
grant execute on function public.admin_list_admins() to authenticated;

revoke all on function public.admin_appoint_admin(text, text, jsonb) from public, anon;
grant execute on function public.admin_appoint_admin(text, text, jsonb) to authenticated;

revoke all on function public.admin_update_admin(uuid, text, text, jsonb) from public, anon;
grant execute on function public.admin_update_admin(uuid, text, text, jsonb) to authenticated;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

revoke all on function public.admin_list_logs() from public, anon;
grant execute on function public.admin_list_logs() to authenticated;

revoke all on function public.admin_get_settings() from public, anon;
grant execute on function public.admin_get_settings() to authenticated;

revoke all on function public.admin_update_settings(text, text, text, boolean, boolean, text) from public, anon;
grant execute on function public.admin_update_settings(text, text, text, boolean, boolean, text) to authenticated;
