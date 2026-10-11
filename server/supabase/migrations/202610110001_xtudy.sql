-- Passwords are managed exclusively by Supabase Auth; never add a password column.
create table public.ai_usage (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 task text not null,model text not null,status text not null default 'pending',input bigint not null default 0,output bigint not null default 0,
 cache_hit bigint not null default 0,cost numeric,currency text,price_snapshot jsonb,created bigint not null default (extract(epoch from now())*1000)::bigint
);
create index on public.ai_usage(user_id,created desc);
alter table public.ai_usage enable row level security;
create policy own_usage_read on public.ai_usage for select to authenticated using(auth.uid()=user_id);
revoke all on public.ai_usage from anon,authenticated;
grant select on public.ai_usage to authenticated;
create table public.ai_budgets(user_id uuid references auth.users(id) on delete cascade,day date, reserved bigint not null,lease_until timestamptz,primary key(user_id,day));
alter table public.ai_budgets enable row level security;
revoke all on public.ai_budgets from anon,authenticated;
create function public.reserve_ai(p_user uuid,p_task text,p_model text,p_reserve bigint) returns uuid language plpgsql security definer set search_path=public as $$
declare b public.ai_budgets;request_id uuid;
begin
 if p_reserve<=0 or p_reserve>200000 then raise exception '文档过大，请缩小范围';end if;
 insert into public.ai_budgets(user_id,day,reserved) values(p_user,current_date,0) on conflict do nothing;
 select * into b from public.ai_budgets where user_id=p_user and day=current_date for update;
 if b.lease_until>now() then raise exception '请等待上一条 AI 请求完成';end if;
 if b.reserved+p_reserve>200000 then raise exception '本日 AI 额度不足';end if;
 update public.ai_budgets set reserved=reserved+p_reserve,lease_until=now()+interval '3 minutes' where user_id=p_user and day=current_date;
 insert into public.ai_usage(user_id,task,model) values(p_user,p_task,p_model) returning id into request_id;
 return request_id;
end $$;
revoke all on function public.reserve_ai(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.reserve_ai(uuid,text,text,bigint) to service_role;
