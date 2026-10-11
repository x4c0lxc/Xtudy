create table public.account_profiles(user_id uuid primary key references auth.users(id) on delete cascade,nickname text not null default 'Xtudy 用户',avatar_path text not null default '',month text not null default '',avatar_changes int not null default 0,nickname_changes int not null default 0);
alter table public.account_profiles enable row level security;
revoke all on public.account_profiles from anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('account-avatars','account-avatars',false,400000,array['image/png']) on conflict(id) do nothing;
create function public.save_account_profile(p_user uuid,p_nickname text default null,p_avatar text default null) returns public.account_profiles language plpgsql security definer set search_path=public as $$
declare r public.account_profiles; m text:=to_char(now() at time zone 'Asia/Shanghai','YYYY-MM');
begin
 insert into account_profiles(user_id) values(p_user) on conflict do nothing;
 select * into r from account_profiles where user_id=p_user for update;
 if r.month<>m then r.month:=m;r.avatar_changes:=0;r.nickname_changes:=0;end if;
 if p_nickname is not null and p_nickname<>r.nickname then
 if char_length(trim(p_nickname)) not between 1 and 30 or p_nickname~'[[:cntrl:]]' then raise exception '昵称需要为1–30个字符。';end if;
 if r.nickname_changes>=5 then raise exception '本月昵称修改次数已用完。';end if;
 r.nickname:=trim(p_nickname);r.nickname_changes:=r.nickname_changes+1;end if;
 if p_avatar is not null and p_avatar<>r.avatar_path then
 if r.avatar_changes>=1 then raise exception '本月头像已修改，下月可再次更改。';end if;
 r.avatar_path:=p_avatar;r.avatar_changes:=r.avatar_changes+1;end if;
 update account_profiles set nickname=r.nickname,avatar_path=r.avatar_path,month=m,avatar_changes=r.avatar_changes,nickname_changes=r.nickname_changes where user_id=p_user returning * into r;
 return r;
end $$;
revoke all on function public.save_account_profile(uuid,text,text) from public,anon,authenticated;
grant execute on function public.save_account_profile(uuid,text,text) to service_role;
