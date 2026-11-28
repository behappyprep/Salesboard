-- Prepared future editorial stories also need real photo review; the presence of a draft image link is not approval.
select cron.alter_job(job_id := 31, command := $gwmed$
insert into public.goodworld_media_search_jobs(candidate_id,query,priority)
select c.id,left(c.draft_title,250),80
from public.goodworld_candidates c
where c.status='pending'
 and c.draft_title is not null and length(trim(c.draft_title))>=3
 and c.draft_body is not null and length(trim(c.draft_body))>=400
 and (
   c.draft_image_url is null
   or (
     c.editorial_priority in (70,60,50,40)
     and not exists(
       select 1 from public.goodworld_media_search_jobs j2
       join public.goodworld_media_assets a2 on a2.search_job_id=j2.id
       where j2.candidate_id=c.id and a2.review_status='approved'
         and a2.reviewed_at is not null
     )
   )
 )
 and not exists(select 1 from public.goodworld_media_search_jobs j where j.candidate_id=c.id)
 and not exists(select 1 from public.goodworld_stories s where s.status='published' and s.source_url=c.source_url)
order by c.published_at desc nulls last limit 20
on conflict do nothing;

update public.goodworld_media_search_jobs j
set status='retry', priority=least(j.priority,40),
    query=case when j.query=c.draft_title then left(coalesce(c.source_name,'')||' '||c.draft_title,250)
               else left(c.draft_title,250) end
from public.goodworld_candidates c
where j.candidate_id=c.id
 and c.status='pending'
 and j.status='searched'
 and j.attempts<3
 and j.last_checked_at <now()-interval '4 hours'
 and c.draft_image_url is null
 and length(trim(coalesce(c.draft_body,'')))>=400
 and not exists(select 1 from public.goodworld_media_assets a where a.search_job_id=j.id);

update public.goodworld_media_search_jobs j
set status='closed'
where j.status in ('pending','retry')
 and j.candidate_id is not null
 and exists(select 1 from public.goodworld_candidates c where c.id=j.candidate_id and c.status<>'pending');
$gwmed$);
