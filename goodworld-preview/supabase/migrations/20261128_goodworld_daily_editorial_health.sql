-- GoodWorld 08:30 preflight and 12:30 post-publication checks, local Bratislava time.
-- Cron runs in GMT; SQL function guards the local hour for DST safety.
create table if not exists goodworld_private.daily_publication_checks (
 run_date date not null,
 check_kind text not null check (check_kind in ('preflight','postcheck')),
 checked_at timestamptz not null default now(),
 status text not null,
 ready_categories integer not null,
 verified_reserve integer not null,
 raw_reserve integer not null,
 published_categories integer not null,
 details jsonb not null default '{}'::jsonb,
 primary key(run_date,check_kind)
);
revoke all on table goodworld_private.daily_publication_checks from public,anon,authenticated;
alter table goodworld_private.daily_publication_checks enable row level security;
CREATE OR REPLACE FUNCTION goodworld_private.check_daily_publication(p_kind text DEFAULT 'auto'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_local timestamp := now() at time zone 'Europe/Bratislava';
  v_date date := (now() at time zone 'Europe/Bratislava')::date;
  v_kind text;
  v_ready integer;
  v_verified integer;
  v_raw integer;
  v_today integer;
  v_days integer;
  v_status text;
  v_result jsonb;
begin
  if p_kind not in ('auto','preview','preflight','postcheck') then
    raise exception 'Invalid publication check mode' using errcode='22023';
  end if;
  if p_kind='auto' then
    if extract(minute from v_local) <> 30 or extract(hour from v_local) not in (8,12) then
      return jsonb_build_object('status','outside_check_window','local_time',v_local);
    end if;
    v_kind:=case when extract(hour from v_local)=8 then 'preflight' else 'postcheck' end;
  elsif p_kind='preview' then v_kind:='preflight';
  else v_kind:=p_kind;
  end if;
  select count(distinct category),count(*) into v_ready,v_verified
    from goodworld_private.editorial_reserve_v;
  select count(*) into v_raw from public.goodworld_candidates
    where status='pending' and editorial_priority in (100,90,80,70,60,50,40);
  select count(distinct category) into v_today
    from public.goodworld_stories
    where status='published'
      and category in ('Medical Miracles','Animal Rescues','Human Kindness',
         'Nature Returns','Happy Endings','Breakthroughs for Good','Lucky Breaks')
      and (published_at at time zone 'Europe/Bratislava')::date=v_date;
  select case when v_ready=7 then coalesce(min(n),0) else 0 end
    into v_days from (select count(*) n from goodworld_private.editorial_reserve_v group by category) z;
  v_status:=case
    when v_kind='preflight' and v_ready=7 then 'ready'
    when v_kind='postcheck' and v_today=7 then 'complete'
    else 'attention_required'
  end;
  v_result:=jsonb_build_object(
    'local_date',v_date,'check_kind',v_kind,'status',v_status,
    'verified_categories',v_ready,'verified_reserve',v_verified,
    'verified_full_days',v_days,'raw_reserve',v_raw,'published_today',v_today,
    'missing_verified_categories',7-v_ready,
    'missing_raw_reserve',greatest(0,49-v_raw));
  if p_kind <> 'preview' then
    insert into goodworld_private.daily_publication_checks
      (run_date,check_kind,status,ready_categories,verified_reserve,raw_reserve,published_categories,details)
    values (v_date,v_kind,v_status,v_ready,v_verified,v_raw,v_today,v_result)
    on conflict (run_date,check_kind) do update set
      checked_at=now(), status=excluded.status,
      ready_categories=excluded.ready_categories,
      verified_reserve=excluded.verified_reserve,
      raw_reserve=excluded.raw_reserve,
      published_categories=excluded.published_categories,
      details=excluded.details;
  end if;
  return v_result;
end;
$function$;
revoke all on function goodworld_private.check_daily_publication(text) from public,anon,authenticated;
select cron.schedule('goodworld-daily-editorial-health','30 6,7,10,11 * * *','select goodworld_private.check_daily_publication();');
