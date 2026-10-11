-- Gateway sessions are issued only after password AND email OTP verification.
-- A raw Supabase password-login JWT cannot bypass the gateway's email challenge.
create table public.verified_sessions (
 token_hash text primary key,user_id uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null
);
create index on public.verified_sessions(user_id);
alter table public.verified_sessions enable row level security;
revoke all on public.verified_sessions from anon,authenticated;
