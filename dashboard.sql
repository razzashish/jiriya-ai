create table if not exists public.user_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','starter','creator','pro'))
);
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) <= 1000),
  status text not null default 'processing' check (status in ('processing','ready','failed')),
  video_url text check (video_url like 'https://%'),
  created_at timestamptz not null default now()
);

alter table public.user_plans enable row level security;
alter table public.videos enable row level security;
revoke all on public.user_plans, public.videos from anon, authenticated;
grant select on public.user_plans, public.videos to authenticated;

drop policy if exists "read own plan" on public.user_plans;
create policy "read own plan" on public.user_plans
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "read own videos" on public.videos;
create policy "read own videos" on public.videos
  for select to authenticated using (user_id = auth.uid());

create or replace function public.get_dashboard()
returns json language sql stable security invoker set search_path = '' as $$
  with p as (
    select coalesce((select plan from public.user_plans where user_id = auth.uid()), 'free') as plan
  ), used as (
    select
      count(*) filter (where date_trunc('day', created_at at time zone 'Asia/Kolkata')
        = date_trunc('day', now() at time zone 'Asia/Kolkata')) as today,
      count(*) as month
    from public.videos
    where user_id = auth.uid() and status <> 'failed'
      and date_trunc('month', created_at at time zone 'Asia/Kolkata')
        = date_trunc('month', now() at time zone 'Asia/Kolkata')
  )
  select json_build_object(
    'plan', p.plan,
    'daily_limit', case p.plan when 'free' then 2 end,
    'monthly_limit', case p.plan when 'free' then 30 when 'starter' then 10
      when 'creator' then 15 else 30 end,
    'used_today', used.today,
    'used_month', used.month,
    'videos', coalesce((select json_agg(v) from (
      select prompt, status, video_url from public.videos
      where user_id = auth.uid() order by created_at desc limit 10) v), '[]'::json)
  ) from p, used;
$$;
revoke all on function public.get_dashboard() from public, anon;
grant execute on function public.get_dashboard() to authenticated;
