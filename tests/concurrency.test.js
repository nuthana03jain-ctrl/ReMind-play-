import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {localDatabase} from '../server/database.js'
import {makeServer} from '../server/main.js'

// Independent HTTP instances must not rely on a shared in-process lock or
// cache for correctness. The local PGlite adapter serialises database queries.
test('two instances isolate 40 participants and save each concurrent finish only once',async t=>{
  const db=await localDatabase()
  const origin='http://127.0.0.1'
  const instances=[makeServer(db,origin),makeServer(db,origin)]
  t.after(async()=>{
    await Promise.all(instances.map(s=>new Promise(resolve=>s.close(resolve))))
    await db.close()
  })
  for(const server of instances){
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
  }
  async function post(instance,op,body={},cookie='',expected=200){
    const port=instances[instance].address().port
    const res=await fetch(origin+':'+port+'/remind/play/api/'+op,{
      method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(25000)
    })
    const data=await res.json()
    assert.equal(res.status,expected,op+' '+res.status+' '+(data.error||''))
    return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]}
  }
  const game='number-rush'
  const {id:cohort}=await db.rpc('cohort',{name:'Concurrency test',starts:'2020-01-01'})
  await db.rpc('assign',{cohort,game,enabled:true,release:'2020-01-01T00:00:00+05:30'})
  const participants=Array.from({length:40},(_,i)=>({
    name:'Participant '+i,host:i%2,id:randomUUID()
  }))
  async function batch(label,fn){
    const times=await Promise.all(participants.map(async(user,i)=>{
      const start=performance.now()
      await fn(user,i)
      return Math.ceil(performance.now()-start)
    }))
    times.sort((a,b)=>a-b)
    t.diagnostic(label+' (ms per participant) p95 '+times[37]+', max '+times.at(-1))
  }
  await batch('register',async u=>{
    const {cookie}=await post(u.host,'register',{name:u.name,password:randomUUID()})
    assert.ok(cookie?.startsWith('remind='))
    u.cookie=cookie
  })
  assert.equal(new Set(participants.map(u=>u.cookie)).size,participants.length)
  await batch('profile on opposite instance',async u=>{
    const {data}=await post(1-u.host,'me',{},u.cookie)
    assert.equal(data.name,u.name)
    assert.deepEqual(data.records,{})
  })
  await batch('start',async u=>{
    const {data}=await post(u.host,'start',{game,level:0,id:u.id},u.cookie)
    assert.equal(data.id,u.id)
  })
  const moves=[0,1,2].flatMap(r=>[
    ...Array.from({length:9},(_,i)=>'number:'+([i+1,9-i,2*(i+1)][r])),'next'
  ])
  await batch('cross-account finish denied',async (u,i)=>{
    const other=participants[(i+1)%participants.length]
    await post(u.host,'finish',{id:other.id,moves},u.cookie,403)
  })
  await batch('simultaneous duplicate finish across both instances',async u=>{
    const results=await Promise.all([0,1].map(host=>post(host,'finish',{id:u.id,moves},u.cookie)))
    assert.equal(results[0].data.points,100)
    assert.deepEqual(results[0].data,results[1].data)
    u.result=results[0].data
  })
  await batch('second scored start denied',async u=>{
    const {data}=await post(1-u.host,'start',{game,level:1,id:randomUUID()},u.cookie,409)
    assert.equal(data.record,'Completed')
  })
  const expected=participants.map(u=>({player:u.name,id:game,...u.result}))
  const byName=(a,b)=>a.player.localeCompare(b.player)
  expected.sort(byName)
  await batch('board',async u=>{
    const {data}=await post(1-u.host,'board',{},u.cookie)
    assert.deepEqual(data.sort(byName),expected)
  })
  const report=await db.rpc('report',{})
  assert.equal(report.attempts.length,participants.length)
  assert.equal(new Set(report.attempts.map(a=>a.member)).size,participants.length)
  assert.ok(report.attempts.every(a=>a.status==='completed'&&a.points===100))
})
