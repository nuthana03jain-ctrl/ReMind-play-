-- Apply after the base ReMind schema. No historical attempts are modified.
begin;
create or replace function remind_private.guard_date_score()
returns trigger language plpgsql set search_path=pg_catalog,remind_private as $$
begin
  if tg_op='INSERT' and not exists (
    select 1 from assignments where cohort=new.cohort and game=new.game and enabled
      and release_at=date_trunc('day',now(),'Asia/Kolkata')
  ) then
    raise exception 'Outside scheduled date' using errcode='P1002';
  end if;
  if new.points is not null and new.points not between 0 and 100 then
    raise exception 'Invalid score' using errcode='P1003';
  end if;
  return new;
end $$;
revoke all on function remind_private.guard_date_score() from public,anon,authenticated;
create or replace trigger scheduled_score before insert or update of points on remind_private.attempts
for each row execute function remind_private.guard_date_score();
create or replace view remind_private.leaderboard
with (security_invoker = true) as
with scored as (
  select member, cohort, game, ms,
    case when finished < timestamptz '2026-12-18 11:04:00+00' then
      least(100,round(points*100.0 / case game
        when 'memory-flip' then 46+24*level
        when 'spot-the-difference' then 34+12*level
        when 'number-rush' then 36*(3+level)*(3+level)-6
        when 'colour-confusion' then 70
        when 'mystery-room' then 58
        else 34 end)::int)
    else points end as points
  from remind_private.attempts where status='completed'
), best as (
  select distinct on (a.member, a.game)
    a.cohort, a.member, a.points, a.ms
  from scored a
  order by a.member, a.game, a.points desc, a.ms
), totals as (
  select cohort, member, sum(points) as total_score,
         count(*) as games_completed, sum(ms) as total_ms
  from best group by cohort, member
)
select c.name as group_name,
       rank() over (partition by t.cohort order by t.total_score desc, t.total_ms) as rank,
       m.name as player, t.total_score, t.games_completed,
       round(t.total_ms / 1000.0, 3) as total_seconds
from totals t
join remind_private.members m on m.id=t.member and m.cohort=t.cohort
join remind_private.cohorts c on c.id=t.cohort
where m.active and m.listed
order by group_name, rank, player;
revoke all on remind_private.leaderboard from public, anon, authenticated;
commit;
select * from remind_private.leaderboard;
