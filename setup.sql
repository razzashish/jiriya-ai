create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade
);
alter table public.profiles
  add column if not exists full_name text,
  add column if not exists email text,
  add column if not exists avatar_url text,
  add column if not exists created_at timestamptz,
  add column if not exists last_login_at timestamptz;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

create or replace function public.sync_profile()
returns setof public.profiles
language sql security definer set search_path = '' as $$
  insert into public.profiles as p (id, full_name, email, avatar_url, created_at, last_login_at)
  select u.id,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
    u.email,
    coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture'),
    u.created_at, u.last_sign_in_at
  from auth.users u where u.id = auth.uid()
  on conflict (id) do update set
    full_name = excluded.full_name, email = excluded.email,
    avatar_url = excluded.avatar_url, created_at = excluded.created_at,
    last_login_at = excluded.last_login_at
  returning p.*;
$$;
revoke all on function public.sync_profile() from public, anon;
grant execute on function public.sync_profile() to authenticated;
