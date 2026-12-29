create or replace function public.get_dashboard()
returns json language sql stable security invoker set search_path = '' as $$
  with p as (
    select coalesce((select plan from public.user_plans where user_id = auth.uid()), 'free') as plan
  ), used as (
    select count(*) as n
    from public.videos v, p
    where v.user_id = auth.uid() and v.status <> 'failed'
      and (p.plan = 'free' or date_trunc('month', v.created_at at time zone 'Asia/Kolkata')
        = date_trunc('month', now() at time zone 'Asia/Kolkata'))
  )
  select json_build_object(
    'plan', p.plan,
    'daily_limit', null,
    'monthly_limit', case p.plan when 'free' then 1 when 'starter' then 6
      when 'creator' then 8 else 15 end,
    'used_today', 0,
    'used_month', used.n,
    'videos', coalesce((select json_agg(x) from (
      select prompt, status, video_url from public.videos
      where user_id = auth.uid() order by created_at desc limit 10) x), '[]'::json)
  ) from p, used;
$$;
