-- Extra protection when more than one server is running. Preserve all old scores.
begin;
create or replace function remind_private.guard_one_play()
returns trigger language plpgsql set search_path = pg_catalog, remind_private as $$
begin
  perform 1 from members where id=new.member for update;
  if tg_op='INSERT' then
    if exists(select from attempts where member=new.member and game=new.game) then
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
commit;
