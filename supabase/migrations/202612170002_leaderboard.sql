begin;
create or replace view remind_private.leaderboard
with (security_invoker = true) as
with best as (
  select distinct on (a.member, a.game)
    a.cohort, a.member, a.points, a.ms
  from remind_private.attempts a
  where a.status = 'completed'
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
