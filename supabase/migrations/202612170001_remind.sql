-- Apply once in the Supabase SQL Editor. Private tables are never exposed via PostgREST.
begin;
create schema remind_private;
create table remind_private.cohorts(
 id uuid primary key default gen_random_uuid(), name text not null unique,
 starts date not null, check(length(name) between 1 and 60)
);
create table remind_private.games(
 id text primary key, title text not null, week int not null check(week between 1 and 6)
);
insert into remind_private.games values ('memory-flip','Memory Flip',1),
('whats-missing','What’s Missing?',1),
('shopping-basket','Shopping Basket',2),
('memory-grid','Memory Grid',2),
('colour-confusion','Colour Confusion',3),
('spot-the-difference','Spot the Difference',3),
('find-the-connection','Find the Connection',4),
('pattern-detective','Pattern Detective',4),
('word-shuffle','Word Shuffle',5),
('picture-swap','Picture Swap',5),
('number-rush','Number Rush',6),
('mystery-room','The Mystery Room',6);
create table remind_private.assignments(
 cohort uuid references remind_private.cohorts, game text references remind_private.games,
 release_at timestamptz not null, enabled boolean not null default true,
 primary key(cohort,game)
);
create table remind_private.members(
 id uuid primary key default gen_random_uuid(), cohort uuid not null references remind_private.cohorts,
 name text not null check(length(name) between 1 and 30), active boolean not null default true,
 listed boolean not null default false, invite_hash text unique, expires timestamptz,
 unique(id,cohort)
);
create unique index member_name on remind_private.members(cohort,lower(name));
create table remind_private.sessions(
 hash text primary key, member uuid not null references remind_private.members,
 expires timestamptz not null
);
create index member_sessions on remind_private.sessions(member);
create table remind_private.attempts(
 id uuid primary key, member uuid not null, cohort uuid not null, game text not null,
 level int not null check(level between 0 and 2), seed integer not null,
 started timestamptz not null default now(), finished timestamptz, points int check(points between 0 and 900),
 ms int check(ms>0), status text not null default 'started' check(status in ('started','abandoned','restarted','completed')),
 foreign key(member,cohort) references remind_private.members(id,cohort),
 foreign key(cohort,game) references remind_private.assignments(cohort,game),
 check((status='completed')=(finished is not null and points is not null and ms is not null))
);
create index member_history on remind_private.attempts(member,game,started desc);
create index cohort_results on remind_private.attempts(cohort,game,status);
revoke all on schema remind_private from public, anon, authenticated;
revoke all on all tables in schema remind_private from public, anon, authenticated;
alter table remind_private.cohorts enable row level security;
alter table remind_private.games enable row level security;
alter table remind_private.assignments enable row level security;
alter table remind_private.members enable row level security;
alter table remind_private.sessions enable row level security;
alter table remind_private.attempts enable row level security;

-- Only the trusted game server can invoke this transaction boundary.
create function public.remind_api(op text, payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,remind_private as $$
declare
 p jsonb := payload;
 m members%rowtype;
 a attempts%rowtype;
 cid uuid;
 result jsonb;
begin
 if op='cohort' then
   insert into cohorts(name,starts) values(p->>'name',(p->>'starts')::date) returning id into cid;
   insert into assignments(cohort,game,release_at)
     select cid,id,((p->>'starts')::date+7*(week-1))::timestamp at time zone 'UTC' from games;
   return jsonb_build_object('id',cid);
 elsif op='assign' then
   update assignments set release_at=(p->>'release')::timestamptz,enabled=(p->>'enabled')::boolean
     where cohort=(p->>'cohort')::uuid and game=p->>'game';
   if not found then raise exception 'unknown assignment'; end if;
 elsif op='invite' then
   insert into members(cohort,name,invite_hash,expires)
     values((p->>'cohort')::uuid,p->>'name',p->>'invite',now()+interval '7 days') returning * into m;
   return jsonb_build_object('id',m.id);
 elsif op in ('reissue','revoke') then
   update members set active=op='reissue',invite_hash=p->>'invite',expires=now()+interval '7 days'
     where id=(p->>'member')::uuid returning * into m;
   if not found then raise exception 'unknown participant'; end if;
   delete from sessions where member=m.id;
 elsif op='report' then
   return jsonb_build_object(
    'cohorts',coalesce((select jsonb_agg(c order by starts,name) from cohorts c),'[]'),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'cohort',cohort,'active',active,'joined',invite_hash is null and active) order by name) from members),'[]'),
    'assignments',coalesce((select jsonb_agg(x order by week,title) from (select a1.*,g.week,g.title,a1.enabled and release_at<=now() eligible from assignments a1 join games g on g.id=a1.game) x),'[]'),
    'attempts',coalesce((select jsonb_agg(t order by started desc) from (select member,game,level,started,finished,status,ms,points from attempts) t),'[]')
   );
 elsif op='claim' then
   update members set invite_hash=null,expires=null where invite_hash=p->>'invite' and active and expires>now() returning * into m;
   if not found then return null; end if;
   insert into sessions values(p->>'session',m.id,now()+interval '49 days');
   return jsonb_build_object('ok',true);
 elsif op='logout' then
   delete from sessions where hash=p->>'session';
 else
   select u.* into m from members u join sessions s on s.member=u.id
     where s.hash=p->>'session' and s.expires>now() and u.active for update of u;
   if not found then return null; end if;
   if op='listing' then
     update members set listed=(p->>'listed')::boolean where id=m.id;
   elsif op='me' then
     return jsonb_build_object('name',m.name,'listed',m.listed,'week',
       (select greatest(1,least(6,1+((now() at time zone 'UTC')::date-starts)/7)) from cohorts where id=m.cohort),
       'available',coalesce((select jsonb_agg(game) from assignments where cohort=m.cohort and enabled and release_at<=now()),'[]'),
       'records',coalesce((select jsonb_object_agg(game,label) from
          (select game,case when bool_or(status='completed') then 'Completed' else 'In progress' end label
           from attempts where member=m.id group by game) x),'{}'));
   elsif op='board' then
     select coalesce(jsonb_agg(x),'[]') into result from (
       select distinct on (u.id,t.game) u.name as player,t.game as id,t.points,t.ms
       from attempts t join members u on u.id=t.member
       where t.cohort=m.cohort and u.listed and u.active and t.status='completed'
       order by u.id,t.game,t.points desc,t.ms asc
     ) x;
     return result;
   elsif op='start' then
     if not exists(select 1 from assignments where cohort=m.cohort and game=p->>'game' and enabled and release_at<=now()) then return null; end if;
     if p->>'previous' is not null then
       update attempts set status='restarted' where id=(p->>'previous')::uuid and member=m.id and status='started';
     end if;
     insert into attempts(id,member,cohort,game,level,seed)
       values((p->>'id')::uuid,m.id,m.cohort,p->>'game',(p->>'level')::int,(p->>'seed')::int)
       on conflict do nothing;
     select * into a from attempts where id=(p->>'id')::uuid and member=m.id and status='started';
     if not found then return null; end if;
     return to_jsonb(a);
   elsif op in ('attempt','finish','abandon') then
     select * into a from attempts where id=(p->>'id')::uuid and member=m.id for update;
     if not found then return null; end if;
     if op='abandon' and a.status='started' then
       update attempts set status='abandoned' where id=a.id;
     elsif op='finish' and a.status='started' then
       update attempts set status='completed',points=(p->>'points')::int,finished=now(),
         ms=greatest(1,round(extract(epoch from (now()-started))*1000))::int
         where id=a.id returning * into a;
     end if;
     return to_jsonb(a);
   else raise exception 'unknown operation';
   end if;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.remind_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.remind_api(text,jsonb) to service_role;
commit;
