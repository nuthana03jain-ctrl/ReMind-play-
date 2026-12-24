import test from 'node:test'
import assert from 'node:assert/strict'
import {supabase} from '../server/database.js'
import {makeServer} from '../server/main.js'
import {randomUUID} from 'node:crypto'

test('Owner can set organiser passwords, restrict delegation and revoke existing sessions',async t=>{
  const owner={id:randomUUID(),email:'owner@example.org',email_confirmed_at:'today'}
  const db=supabase({SUPABASE_URL:'https://example.supabase.co',ADMIN_USER_ID:owner.id,SUPABASE_SECRET_KEY:'mock'})
  const request=global.fetch
  let staff,password,delivered
  const sessions=new Map()
  db.organiserSession=async(value,id)=>value?sessions.set(id,value):sessions.get(id)||{}
  t.mock.method(global,'fetch',async(url,opts)=>{
    const path=new URL(url).pathname.slice('/auth/v1/'.length)
    const body=JSON.parse(opts.body||'{}')
    if(path==='admin/users/'+owner.id)return Response.json(owner)
    if(path==='admin/users'&&opts.method==='GET')return Response.json({users:staff?[owner,staff]:[owner]})
    if(path==='admin/users'){
      password=body.password
      staff={id:randomUUID(),app_metadata:body.app_metadata,email:body.email,email_confirmed_at:'today'}
      return Response.json(staff)
    }
    if(path==='admin/users/'+staff?.id){
      if(body.password)password=body.password
      Object.assign(staff.app_metadata,body.app_metadata)
      return Response.json(staff)
    }
    if(path==='recover'){delivered=body.email;return new Response(null,{status:204})}
    if(path==='token'){
      if(body.email===owner.email&&body.password==='owner-test')return Response.json({user:owner})
      if(body.email===staff?.email&&body.password===password)return Response.json({user:staff})
    }
    return Response.json({},{status:400})
  })
  const origin='https://test.example'
  const server=makeServer(db,origin)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  async function call(op,body={},cookie='',status=200){
    const res=await request('http://127.0.0.1:'+server.address().port+'/remind/play/api/'+op,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
    assert.equal(res.status,status,op)
    return {cookie:res.headers.get('set-cookie')?.split(';')[0],data:await res.json()}
  }
  const ownerLogin={username:'nuthana',password:'owner-test'}
  const a=(await call('login',ownerLogin)).cookie
  await call('ownerRecovery',{username:'nuthana'})
  assert.equal(delivered,owner.email)
  const user={username:'Priya Jain'}
  const details={...user,password:'Abcd1234!x'}
  await call('admin/staffPassword',{...user,password:'Abcd1234!'},a,400)
  await call('admin/staffPassword',details,a)
  await call('admin/staffPassword',details,a,409)
  assert.equal(staff.email,'staff-priya.jain@remind.invalid')
  const first=(await call('login',{...details,username:'priya  jain'})).cookie
  await call('admin/staffPassword',details,first,403)
  await call('admin/staffPassword',{...details,id:staff.id,password:'replacement-password'},a)
  await call('admin/team',{},first,401)
  await call('login',details,'',401)
  details.password='replacement-password'
  const b=(await call('login',details)).cookie
  await call('admin/team',{},b,403)
  await call('admin/disableStaff',{id:staff.id},b,403)
  assert.equal((await call('admin/team',{},a)).data.length,1)
  await call('admin/disableStaff',{id:staff.id},a)
  await call('admin/team',{},b,401)
  await call('login',details,'',401)
  await call('admin/team',{},a)
})
