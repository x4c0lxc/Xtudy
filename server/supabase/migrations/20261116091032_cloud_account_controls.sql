create table public.cloud_account_controls (
  user_id uuid primary key references auth.users(id) on delete cascade,
  deleted_at timestamptz,
  daily_limit integer check (daily_limit between 0 and 10000000),
  quota_reset_at bigint
);

alter table public.cloud_account_controls enable row level security;
revoke all on public.cloud_account_controls from public, anon, authenticated;
grant select, insert, update on public.cloud_account_controls to service_role;

create function public.manage_cloud_account(p_user uuid, p_action text, p_limit integer default null)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_action is null or p_action not in ('delete', 'restore', 'reset', 'limit') then
    raise exception 'Invalid account action';
  end if;
  insert into public.cloud_account_controls(user_id) values (p_user) on conflict do nothing;
  case p_action
    when 'delete' then
      update public.cloud_account_controls set deleted_at = now()
        where user_id = p_user and deleted_at is null;
      delete from public.verified_sessions where user_id = p_user;
    when 'restore' then
      update public.cloud_account_controls set deleted_at = null where user_id = p_user;
    when 'reset' then
      update public.cloud_account_controls
        set quota_reset_at = floor(extract(epoch from clock_timestamp()) * 1000)::bigint
        where user_id = p_user;
    when 'limit' then
      update public.cloud_account_controls set daily_limit = p_limit where user_id = p_user;
  end case;
end;
$$;

create function public.begin_cloud_ai(p_user uuid, p_request uuid, p_task text, p_model text,
  p_input_reserve integer, p_max_output integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  controls public.cloud_account_controls;
  day_start bigint;
  used bigint;
  allowed integer := p_max_output;
begin
  insert into public.cloud_account_controls(user_id) values (p_user) on conflict do nothing;
  select * into controls from public.cloud_account_controls where user_id = p_user for update;
  if controls.deleted_at is not null then raise exception using message = 'account_deleted'; end if;

  if controls.daily_limit is not null then
    if exists (select 1 from public.ai_usage where user_id = p_user and status = 'pending'
      and created >= floor(extract(epoch from clock_timestamp() - interval '3 minutes') * 1000)) then
      raise exception using message = 'request_pending';
    end if;
    day_start := (extract(epoch from
      (date_trunc('day', clock_timestamp() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai')
      ) * 1000)::bigint;
    select coalesce(sum(input + output), 0) into used from public.ai_usage
      where user_id = p_user and status = 'completed'
        and created >= day_start and created > coalesce(controls.quota_reset_at, -1);
    allowed := least(p_max_output, controls.daily_limit - used - p_input_reserve);
    if allowed <= 0 then raise exception using message = 'quota_exhausted'; end if;
  end if;

  insert into public.ai_usage(id,user_id,task,model,status,created)
    values (p_request,p_user,p_task,p_model,'pending',
      greatest(floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
        coalesce(controls.quota_reset_at + 1, 0)));
  return allowed;
end;
$$;

revoke all on function public.manage_cloud_account(uuid,text,integer) from public, anon, authenticated;
revoke all on function public.begin_cloud_ai(uuid,uuid,text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.manage_cloud_account(uuid,text,integer) to service_role;
grant execute on function public.begin_cloud_ai(uuid,uuid,text,text,integer,integer) to service_role;
