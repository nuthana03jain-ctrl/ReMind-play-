import test from 'node:test'
import assert from 'node:assert/strict'
import {supabase} from '../server/database.js'
import {makeServer} from '../server/main.js'
test('Recovery handles empty success, email limits and rejected delivery',async t=>{
  const db=supabase({SUPABASE_URL:'https://example.supabase.co',ADMIN_USER_ID:'test',SUPABASE_SECRET_KEY:'mock'})
  const origin='https://test.example'
  const server=makeServer(db,origin)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const request=global.fetch
  let result
  t.mock.method(global,'fetch',async url=>url.includes('/admin/users/')?Response.json({email:'admin@example.org'}):result)
  for(const [status,code,expected] of [[204,null,/ok/],[429,'over_email_send_rate_limit',/paused/],[403,'email_address_not_authorized',/SMTP/]]){
    result=code?Response.json({error_code:code},{status}):new Response(null,{status})
    const res=await request('http://127.0.0.1:'+server.address().port+'/remind/play/api/recover',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'admin@example.org'})})
    assert.match(await res.text(),expected)
  }
})
test('Sign-in links are restricted to the confirmed organiser',async t=>{
  const db=supabase({SUPABASE_URL:'https://example.supabase.co',ADMIN_USER_ID:'organiser',SUPABASE_SECRET_KEY:'mock'})
  const user={id:'organiser',email:'owner@example.org',email_confirmed_at:'2025-01-01'}
  const calls=[]
  t.mock.method(global,'fetch',async(url,options)=>{
    if(url.includes('/otp?')){
      calls.push([new URL(url).searchParams.get('redirect_to'),JSON.parse(options.body)])
      return new Response(null,{status:204})
    }
    return Response.json(user)
  })
  const redirect='https://test.example/remind/play/admin/login'
  await db.emailLink('other@example.org',redirect)
  assert.equal(calls.length,0)
  await db.emailLink(user.email,redirect)
  assert.deepEqual(calls,[[redirect,{email:user.email,create_user:false}]])
  assert.equal(await db.verifyLink('mock'),true)
  user.id='different'
  assert.equal(await db.verifyLink('mock'),false)
  user.id='organiser'
  user.email_confirmed_at=null
  assert.equal(await db.verifyLink('mock'),false)
})
