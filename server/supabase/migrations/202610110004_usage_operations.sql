create view public.ai_operations with(security_invoker=true) as
select user_id,case when task<>'' then task else id::text end task,
string_agg(distinct model,',') model,sum(input) input,sum(output) output,sum(cache_hit) cache_hit,
case when count(cost)=count(*) and count(distinct currency)=1 then sum(cost) else null end cost,
case when count(distinct currency)=1 then max(currency) else null end currency,
max(created) created,count(*) api_calls,
case when bool_and(status='completed') then 'completed' else 'unconfirmed' end status
from public.ai_usage group by user_id,case when task<>'' then task else id::text end;
revoke all on public.ai_operations from anon,authenticated;
