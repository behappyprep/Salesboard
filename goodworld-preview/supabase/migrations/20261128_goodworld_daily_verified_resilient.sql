-- GoodWorld: robust daily 09:00 Europe/Bratislava publication.
-- Applied to project jdmpmrhyjitmjyjuhtds on 2026-11-28.
-- Keep strict photo approvals, per-category one/day, and transaction-level advisory lock.
CREATE OR REPLACE FUNCTION goodworld_private.publish_daily_verified(p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_local timestamp := now() at time zone 'Europe/Bratislava';
  v_date date := (now() at time zone 'Europe/Bratislava')::date;
  v_total integer := 0;
  v_new integer := 0;
  v_eligible integer := 0;
  v_stories jsonb := '[]'::jsonb;
  v_render_request bigint;
  v_status text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('goodworld_daily_editorial_publish_2026'));
  select count(distinct s.category) into v_total from public.goodworld_stories s
    where s.status='published' and s.category in ('Medical Miracles','Animal Rescues','Human Kindness',
      'Nature Returns','Happy Endings','Breakthroughs for Good','Lucky Breaks')
    and (s.published_at at time zone 'Europe/Bratislava')::date=v_date;
  select count(*) into v_eligible from goodworld_private.editorial_ready_v;

  if p_dry_run then
    return jsonb_build_object('status','dry_run','date',v_date,'already_published',v_total,
      'ready_by_category',(select coalesce(jsonb_agg(jsonb_build_object('category',category,'title',draft_title)), '[]'::jsonb) from goodworld_private.editorial_ready_v));
  end if;

  if extract(hour from v_local)<9 or extract(hour from v_local)>12 then
    return jsonb_build_object('status','outside_09_window','date',v_date,
      'published_today',v_total,'ready',v_eligible);
  end if;

  if v_total>=7 then
    v_status:='already_complete';
  elsif v_eligible=0 then
    v_status:='no_ready';
  else
    with chosen as (
      select * from goodworld_private.editorial_ready_v order by category limit (7-v_total)
    ),
    added as (
      insert into public.goodworld_stories(
        slug,title,summary,body,category,image_url,source_url,source_name,
        status,published_at,story_country,story_region
      )
      select 'news-'||replace(c.candidate_id::text,'-',''),c.draft_title,c.draft_summary,c.draft_body,
             c.category,c.draft_image_url,c.source_url,c.source_name,'published',now(),c.story_country,
             coalesce(c.discovery_region,'Worldwide')
      from chosen c
      returning id,slug,category,source_url,image_url
    ),
    images as (
      insert into public.goodworld_story_images(
        story_id,image_url,credit,credit_url,alt_text,rights_basis,rights_url,
        image_source_page,image_license,image_kind,image_rights_status
      )
      select a.id,a.image_url,c.draft_image_credit,c.draft_image_credit_url,c.draft_image_alt,
          c.rights_evidence||' Visual review: '||c.visual_notes,c.draft_image_rights_url,
          c.source_page,c.draft_image_license,c.draft_image_kind,'allowed_auto'
      from added a join chosen c on a.source_url=c.source_url
      returning story_id
    ),
    audits as (
      insert into goodworld_private.photo_editorial_audits(
        story_id,image_url,review_status,visual_reviewed_at,reviewer_notes
      )
      select a.id,a.image_url,'approved',c.photo_reviewed_at,
       'Previously reviewed licensed image; no redundant image re-approval at publish time. '||c.visual_notes
      from added a join chosen c on a.source_url=c.source_url
      returning story_id
    ),
    marked as (
      update public.goodworld_candidates c set status='published',published_story_id=a.id
      from added a where c.source_url=a.source_url and c.status='pending'
      returning c.id
    ),
    linked as (
      update public.goodworld_media_assets m set story_id=a.id
      from added a join chosen c on c.source_url=a.source_url
      where m.id=c.asset_id
      returning m.id
    )
    select count(*),coalesce(jsonb_agg(jsonb_build_object('slug',slug,'category',category)), '[]'::jsonb)
      into v_new,v_stories from added;
    v_status:=case when v_new>0 then 'published' else 'no_ready' end;
  end if;

  select count(distinct s.category) into v_total from public.goodworld_stories s
    where s.status='published' and s.category in ('Medical Miracles','Animal Rescues','Human Kindness',
      'Nature Returns','Happy Endings','Breakthroughs for Good','Lucky Breaks')
    and (s.published_at at time zone 'Europe/Bratislava')::date=v_date;

  insert into goodworld_private.daily_editorial_runs
     (run_date,first_attempt_at,last_attempt_at,attempts,status,new_stories,total_today,details)
  values (v_date,now(),now(),1,v_status,v_new,v_total,jsonb_build_object('new_stories',v_stories,'ready_before',v_eligible))
  on conflict (run_date) do update set
    last_attempt_at=now(),
    attempts=goodworld_private.daily_editorial_runs.attempts+1,
    status=excluded.status,
    new_stories=goodworld_private.daily_editorial_runs.new_stories+excluded.new_stories,
    total_today=excluded.total_today,
    details=excluded.details;

  if v_new>0 and exists(
      select 1 from vault.decrypted_secrets
      where name='goodworld_render_deploy_hook'
      and decrypted_secret like 'https://api.render.com/deploy/srv-dbbtbitpkucs73eel9u0?key=%'
      and decrypted_secret not like '%&ref=%'
  ) then
    select net.http_post(
        url:=(select decrypted_secret from vault.decrypted_secrets
              where name='goodworld_render_deploy_hook' limit 1),
        headers:='{"Content-Type":"application/json"}'::jsonb,
        body:='{}'::jsonb,
        timeout_milliseconds:=15000
      ) into v_render_request;
  end if;

  return jsonb_build_object('status',v_status,'date',v_date,'new_stories',v_new,
    'published_today',v_total,'ready_before',v_eligible,'articles',v_stories,
    'site_refresh_requested',v_render_request is not null);
end;
$function$;

-- pg_cron uses UTC/GMT; function checks the Bratislava wall clock including DST.
select cron.alter_job(job_id := 32, schedule := '0,10,20,30,40,50 7-11 * * *', command := 'select goodworld_private.publish_daily_verified(false);', active := true);
