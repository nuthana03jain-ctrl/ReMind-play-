-- Extra protection when more than one server is running. Preserve all old scores.
begin;
create or replace function remind_private.guard_one_play()
returns trigger language plpgsql set search_path = pg_catalog, remind_private as $$
begin
  perform 1 from members where id=new.member for update;
  if tg_op='INSERT' then
    if exists(select from attempts where member=new.member and game=new.game and status='completed') then
      raise exception 'Attempt already used' using errcode='P1001';
    end if;
  elsif old.status<>'started' or new.status not in ('completed','abandoned')
    or (new.status='completed' and exists(
      select from attempts where member=new.member and game=new.game and status='completed'
    )) then
    raise exception 'Attempt already used' using errcode='P1001';
  end if;
  return new;
end $$;
revoke all on function remind_private.guard_one_play() from public, anon, authenticated;
create or replace trigger one_play before insert or update of status on remind_private.attempts
for each row execute function remind_private.guard_one_play();

create or replace function remind_private.guard_date_score()
returns trigger language plpgsql set search_path=pg_catalog,remind_private as $$
begin
  if tg_op='INSERT' and not exists (
    select 1 from assignments where cohort=new.cohort and game=new.game and enabled
      and release_at<=now() and release_at=date_trunc('day',release_at,'Asia/Kolkata')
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
commit;
