-- Required when a project disables automatically exposing newly created tables.
-- Only the server-held role can access gateway data; clients remain restricted.
grant usage on schema public to service_role;
grant select,insert,update,delete on public.ai_usage,public.ai_budgets,public.verified_sessions,public.account_profiles to service_role;
grant select on public.ai_operations to service_role;
