// Dots are reserved for spaces in internal Auth addresses. Existing names stay unchanged.
const staffEmail=name=>'staff-'+name.replaceAll(' ','.')+'@remind.invalid'
import {readFile} from 'node:fs/promises'
import {randomUUID,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {PGlite} from '@electric-sql/pglite'

export async function localDatabase(path){
  const db=new PGlite(path)
  await db.waitReady
  const exists=await db.query("select to_regnamespace('remind_private') is not null as ready")
  if(!exists.rows[0].ready){
    await db.exec("do $$ begin if not exists(select from pg_roles where rolname='anon') then create role anon; create role authenticated; create role service_role; end if; end $$")
    await db.exec(await readFile(new URL('../supabase/migrations/202612170001_remind.sql',import.meta.url),'utf8'))
  }
  await db.exec(await readFile(new URL('../supabase/migrations/202612170003_one_play.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../supabase/migrations/202612180004_calendar.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../supabase/migrations/202612180005_open_until_complete.sql',import.meta.url),'utf8'))
  // Local test accounts only. Hosted accounts use Supabase Auth.
  await db.exec('create table if not exists remind_private.test_auth(id uuid primary key,salt text,digest bytea)')
  await db.exec('create table if not exists remind_private.resources(cohort uuid primary key, dates jsonb)')
  const derive=promisify(scrypt)
  // The local pilot uses ephemeral organiser identities and never contacts Auth.
  await db.exec('create table if not exists remind_private.activity_done(cohort uuid, slot text, primary key(cohort,slot))')
  const team=new Map()
  const organisers={
    async team(){
      return [...team.values()].map(({id,name,active})=>({id,name,active}))
    },
    async staffActive(id){
      return [...team.values()].some(m=>m.id===id&&m.active)
    },
    async staffPassword(name,password,id){
      const salt=randomBytes(16)
      const digest=await derive(password,salt,32)
      const row=team.get(name)
      if(id?(!row?.active||row.id!==id):row)throw Error('Account changed')
      team.set(name,{name,id:id||randomUUID(),active:true,salt,digest})
    },
    async disableStaff(id){
      const m=[...team.values()].find(row=>row.id===id)
      if(!m)return false
      m.active=false
      return true
    },
    async authenticate(name,password){
      if(name==='nuthana')return await this.login(name,password)&&'owner'
      const m=team.get(name)
      if(!m?.active||!m.digest)return false
      return timingSafeEqual(await derive(password,m.salt,32),m.digest)&&m.id
    }
  }
  return {
    ...organisers,
    async markDone(cohort,slot){
      await db.query('insert into remind_private.activity_done values ($1,$2) on conflict do nothing',[cohort,slot])
    },
    async progress(cohort){
      return (await db.query('select slot from remind_private.activity_done where cohort=$1',[cohort])).rows.map(r=>r.slot)
    },
    async resources(id,dates){
      if(dates)await db.query('insert into remind_private.resources values ($1,$2) on conflict(cohort) do update set dates=excluded.dates',[id,JSON.stringify(dates)])
      return (await db.query('select dates from remind_private.resources where cohort=$1',[id])).rows[0]?.dates||{}
    },
    async registerPlayer(id,password){
      const salt=randomBytes(16).toString('hex')
      await db.query('insert into remind_private.test_auth values ($1,$2,$3)',[id,salt,await derive(password,salt,32)])
    },
    async changePlayerPassword(id,password){
      const salt=randomBytes(16).toString('hex')
      const result=await db.query('update remind_private.test_auth set salt=$2,digest=$3 where id=$1 returning id',[id,salt,await derive(password,salt,32)])
      return result.rows.length===1
    },
    async playerLogin(id,password){
      const {rows:[row]}=await db.query('select salt,digest from remind_private.test_auth where id=$1',[id])
      return !!row&&timingSafeEqual(await derive(password,row.salt,32),new Uint8Array(row.digest))
    },
    close:()=>db.close(),
    async rpc(op,payload){
      const result=await db.query('select public.remind_api($1,$2::jsonb) as data',[op,JSON.stringify(payload)])
      return result.rows[0].data
    }
  }
}

export function supabase(env){
  const url=env.SUPABASE_URL?.trim().replace(/(?:\/rest\/v1)?\/?$/,'')
  const key=env.SUPABASE_SECRET_KEY?.trim()
  const admin=env.ADMIN_USER_ID?.trim()
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key||!admin)throw Error('Configure Supabase URL, secret key and admin user ID')
  async function send(path,body,method='POST',access){
    const res=await fetch(url+path,{method,headers:{apikey:key,...(access?{Authorization:'Bearer '+access}:{}),'Content-Type':'application/json'},
      redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify(body)})
    if(!res.ok){
      const problem=await res.json().catch(()=>({}))
      throw Object.assign(Error('Supabase request failed'),{code:problem.error_code||problem.code,upstreamStatus:res.status})
    }
    if(path.startsWith('/auth/v1/recover?')||path.startsWith('/auth/v1/otp?'))return
    return res.json()
  }
  return {
    // One private marker per activity avoids lost updates from simultaneous completions.
    async markDone(cohort,slot){
      await this.resources('progress/'+cohort+'/'+slot,{done:true})
    },
    async progress(cohort){
      const slots=[]
      for(let offset=0;;offset+=100){
        const rows=await send('/storage/v1/object/list/remind-schedules',{
          prefix:'progress/'+cohort+'/',limit:100,offset,sortBy:{column:'name',order:'asc'}
        })
        for(const row of rows)if(row.name.endsWith('.json'))slots.push(row.name.slice(0,-5))
        if(rows.length<100)return slots
      }
    },
    async resources(id,dates){
      const file='remind-schedules/'+id+'.json'
      const path=dates?file:'authenticated/'+file+'?v='+Date.now()
      const response=await fetch(url+'/storage/v1/object/'+path,{
        method:dates?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{apikey:key,...(dates?{'Content-Type':'application/json','x-upsert':'true','Cache-Control':'max-age=0'}:{})},
        body:JSON.stringify(dates)
      })
      const result=await response.json()
      if(!dates&&result.code==='NoSuchKey')return {}
      if(!response.ok)throw Error('Schedule unavailable')
      return result
    },
    lesson(range){
      return fetch(url+'/storage/v1/object/authenticated/remind-lessons/1_preview.mp4',{
        headers:{apikey:key,...(range?{Range:range}:{})},redirect:'error'
      })
    },
    // UUID-based internal aliases keep participant email addresses out of the app.
    async registerPlayer(id,password){
      const user=await send('/auth/v1/admin/users',{
        email:'player-'+id+'@remind.invalid',password,email_confirm:true,app_metadata:{remind_member:id}
      })
      if(user.app_metadata?.remind_member!==id)throw Error('Player account was not linked')
    },
    async changePlayerPassword(id,password){
      // Match the immutable member metadata and internal alias, never a display name.
      for(let page=1;page<=100;page++){
        const {users}=await send('/auth/v1/admin/users?page='+page+'&per_page=100',undefined,'GET')
        const user=users.find(u=>u.id!==admin&&u.app_metadata?.remind_member===id&&u.email==='player-'+id+'@remind.invalid')
        if(user){
          const updated=await send('/auth/v1/admin/users/'+user.id,{password},'PUT')
          return updated.id===user.id
        }
        if(users.length<100)break
      }
      return false
    },
    async playerLogin(id,password){
      const result=await send('/auth/v1/token?grant_type=password',{email:'player-'+id+'@remind.invalid',password})
      return result.user?.app_metadata?.remind_member===id&&result.user.id!==admin
    },
    rpc:(op,payload)=>send('/rest/v1/rpc/remind_api',{op,payload}),
    async verifyOrganiser(){
      const user=await send('/auth/v1/admin/users/'+encodeURIComponent(admin),undefined,'GET')
      return user.id===admin
    },
    async team(){
      const rows=[]
      for(let page=1;page<=100;page++){
        const {users}=await send('/auth/v1/admin/users?page='+page+'&per_page=100',undefined,'GET')
        for(const user of users){
          const name=user.app_metadata?.remind_organiser
          if(user.id!==admin&&typeof name==='string'&&user.email===staffEmail(name))
            rows.push({id:user.id,name,active:user.app_metadata.enabled===true})
        }
        if(users.length<100)break
      }
      return rows
    },
    async staffActive(id){
      if(id===admin)return false
      const user=await send('/auth/v1/admin/users/'+id,undefined,'GET')
      return user.id===id&&!!user.app_metadata?.remind_organiser&&user.app_metadata.enabled===true
    },
    async staffPassword(name,password,id){
      if(id){
        await send('/auth/v1/admin/users/'+id,{password},'PUT')
        return
      }
      await send('/auth/v1/admin/users',{email:staffEmail(name),email_confirm:true,password,
        app_metadata:{remind_organiser:name,enabled:true}})
    },
    async disableStaff(id){
      if(!await this.staffActive(id))return false
      await send('/auth/v1/admin/users/'+id,{app_metadata:{enabled:false}},'PUT')
      return true
    },
    async ownerRecovery(redirect){
      const user=await send('/auth/v1/admin/users/'+admin,undefined,'GET')
      await send('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{email:user.email})
    },
    async resetOrganiser(name,code,password){
      if(name!=='nuthana')return false
      const {email}=await send('/auth/v1/admin/users/'+admin,undefined,'GET')
      const result=await send('/auth/v1/verify',{type:'recovery',email,token:code})
      if(result.user?.id!==admin)return false
      const updated=await send('/auth/v1/admin/users/'+admin,{password},'PUT')
      return updated.id===admin?'owner':false
    },
    async authenticate(name,password){
      const owner=name==='nuthana'
      const email=owner?(await send('/auth/v1/admin/users/'+admin,undefined,'GET')).email:staffEmail(name)
      const {user}=await send('/auth/v1/token?grant_type=password',{email,password})
      if(!user?.email_confirmed_at)return false
      if(owner)return user.id===admin?'owner':false
      return user.id!==admin&&user.app_metadata?.remind_organiser===name&&user.app_metadata.enabled===true?user.id:false
    },
    async reset(access,password){
      const user=await send('/auth/v1/user',undefined,'GET',access)
      if(user.id!==admin)return false
      const updated=await send('/auth/v1/user',{password},'PUT',access)
      return updated.id===admin
    }
  }
}
