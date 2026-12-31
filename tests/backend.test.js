import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {localDatabase} from '../server/database.js'
import {makeServer} from '../server/main.js'
import {once} from 'node:events'

test('participant access, scoring, concurrency, release and privacy',async t=>{
 const db=await localDatabase()
 const secret=randomUUID()
 db.login=async(_,s)=>s===secret
 const origin='http://127.0.0.1:3017'
 const server=makeServer(db,origin)
 server.listen(3017,'127.0.0.1')
 await once(server,'listening')
 t.after(async()=>{server.close();await db.close()})
 const call=async(op,body={},cookie='',expected=200)=>{
   const res=await fetch(origin+'/remind/play/api/'+op,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
   const data=await res.json()
   assert.equal(res.status,expected,op+' '+res.status+' '+data?.error)
   return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]}
 }
 await call('admin/report',{},'',401)
 await call('login',{username:'nuthana',password:'wrong'},'',401)
 const admin=(await call('login',{username:'nuthana',password:secret})).cookie
 const manage=async(op,p)=> (await call('admin/'+op,p,admin)).data
 const cohort=(await manage('cohort',{name:'Pilot',starts:'2020-01-01'})).id
 async function add(i,group=cohort){
   const {link,id}=await manage('invite',{name:'Player '+i,cohort:group})
   const invite=link.split('=')[1]
   const {cookie}=await call('claim',{invite})
   await call('claim',{invite},'',403)
   assert.equal((await call('me',{},cookie)).data.listed,true)
   return {cookie,id}
 }
 const players=await Promise.all(Array.from({length:30},(_,i)=>add(i)))
 const original=db.rpc.bind(db)
 let reports=0
 db.rpc=async(op,data)=>{
   if(op==='report'){
     reports++
     await new Promise(resolve=>setTimeout(resolve,25))
   }
   return original(op,data)
 }
 const batch=async op=>{
   const started=performance.now()
   const responses=await Promise.all(players.map(async player=>{
     const {data}=await call(op,{},player.cookie)
     if(op==='me')assert.equal(data.name,'Player '+players.indexOf(player))
     if(op==='board')assert.equal(data.length,players.length)
     return performance.now()-started
   }))
   t.diagnostic(op+' 30 simultaneous requests, slowest '+Math.round(Math.max(...responses))+' ms')
 }
 await batch('me')
 assert.ok(reports<players.length)
 t.diagnostic('Shared report reads: '+reports)
 const {cookie}=players[0]
 await call('admin/report',{},cookie,401)
 const slot={cohort,game:'resource-2-3',enabled:true,release:'2099-01-01T00:00:00+05:30'}
 const lesson={...slot,title:'Focus & recall',link:'https://drive.google.com/file/d/1234567890abc/view'}
 await call('admin/resource',lesson,cookie,401)
 await call('admin/resource',{...lesson,link:'https://example.org'},admin,400)
 await manage('resource',lesson)
 const lookup=data=>data.resources.find(a=>a.game===slot.game)
 const preview=lesson.link.replace('/view','/preview')
 assert.equal(lookup(await manage('report')).link,preview)
 assert.equal(lookup((await call('me',{},cookie)).data).link,undefined)
 await manage('resource',{...slot,release:'2025-01-01T00:00:00+05:30'})
 assert.equal(lookup((await call('me',{},cookie)).data).link,preview)
 await manage('resource',{...slot,link:'',enabled:false})
 assert.equal(lookup(await manage('report')).link,undefined)
 const edit={cohort,game:slot.game,title:'Recall & focus <Part 1>'}
 await call('admin/videoTitle',edit,cookie,401)
 await call('admin/videoTitle',{...edit,title:' '},admin,400)
 await call('admin/videoTitle',{...edit,description:'x'.repeat(301)},admin,400)
 const description='Nutrition & recovery <Part 1>'
 await manage('videoTitle',{...edit,description})
 assert.equal(lookup(await manage('report')).description,description)
 await manage('videoTitle',edit)
 const renamed=lookup((await call('me',{},cookie)).data)
 assert.equal(renamed.title,edit.title)
 assert.equal(renamed.description,description)
 await manage('videoTitle',{...edit,description:''})
 assert.equal(lookup(await manage('report')).description,'')
 assert.equal(renamed.enabled,false)
 assert.equal(renamed.date,'2099-01-01')
 const game='number-rush'
 const moves=[0,1,2].flatMap(r=>[...Array.from({length:9},(_,i)=>'number:'+([i+1,9-i,2*(i+1)][r])),'next'])
 await call('start',{game,level:0,id:randomUUID()},cookie,403)
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10)+'T00:00:00+05:30'
 for(const id of [game,'memory-grid'])await manage('assign',{game:id,cohort,enabled:true,release:today})
 const attempts=await Promise.all(players.map(async u=>(await call('start',{game,level:0,id:randomUUID()},u.cookie)).data))
 const id=attempts[0].id
 await call('finish',{id,moves},players[1].cookie,403)
 await call('finish',{id,moves:['complete'],points:999},cookie,422)
 await Promise.all(players.map(async (u,i)=>{
    const body={id:attempts[i].id,moves,points:999}
    const both=await Promise.all([call('finish',body,u.cookie),call('finish',body,u.cookie)])
    assert.equal(both[0].data.points,100)
    assert.deepEqual(both[0].data,both[1].data)
 }))
 await batch('board')
 const report=await manage('report')
 assert.equal(report.attempts.length,30)
 assert.equal(report.attempts.filter(a=>a.status==='completed').length,30)
 assert.equal((await call('board',{},cookie)).data.length,30)
 assert.equal((await call('me',{},cookie)).data.records[game],'Completed')
 await call('listing',{listed:false},cookie,400)
 assert.equal((await call('board',{},cookie)).data.length,30)
 const users=await Promise.all(Array.from({length:20},(_,i)=>call('register',{name:'Test '+i,password:randomUUID()})))
 assert.equal(new Set(users.map(x=>x.cookie)).size,20)
 await call('register',{name:'test 1',password:randomUUID()},'',409)
 await call('admin/report',{},users[0].cookie,401)
 await call('start',{game,level:2,id:randomUUID()},cookie,409)
 await call('start',{game,level:0,id:randomUUID(),previous:id},cookie,409)
 const race=await Promise.all([0,1].map(level=>fetch(origin+'/remind/play/api/start',{
   method:'POST',headers:{origin,cookie,'content-type':'application/json'},
   body:JSON.stringify({game:'memory-grid',level,id:randomUUID()})
 })))
 assert.ok(race.some(r=>r.ok)&&race.every(r=>[200,409].includes(r.status)))
 const active=await race.find(r=>r.ok).json()
 await call('abandon',{id:active.id},cookie)
 await call('start',{game:'memory-grid',level:1,id:randomUUID()},cookie)
 const session=(await import('node:crypto')).createHash('sha256').update(cookie.split('=')[1]).digest('hex')
 const ids=[randomUUID(),randomUUID()]
 for(const id of ids)await db.rpc('start',{session,id,game:'memory-grid',level:0,seed:1})
 await db.rpc('finish',{session,id:ids[0],points:75})
 await assert.rejects(db.rpc('finish',{session,id:ids[1],points:100}),{code:'P1001'})
 await assert.rejects(db.rpc('start',{session,id:randomUUID(),game,level:0,seed:1}),{code:'P1001'})
 const account={name:'Player 0',password:randomUUID()}
 await call('setPassword',account,players[1].cookie,403)
 await call('setPassword',account,cookie)
 await call('playerLogin',{...account,password:randomUUID()},'',401)
 const returned=(await call('playerLogin',account)).cookie
 await call('start',{game,id:randomUUID(),level:0},returned,409)
 await call('me',{},cookie,403)
 const member=players[0].id
 await call('admin/resetCode',{member},returned,401)
 const {code}=await manage('resetCode',{member})
 assert.match(code,/^\d{12}$/)
 await call('me',{},returned,403)
 const change={...account,code,password:randomUUID()}
 await call('resetPlayer',{...change,name:'Player 1'},'',400)
 await call('resetPlayer',change)
 await call('resetPlayer',change,'',400)
 await call('playerLogin',account,'',401)
 const restored=await call('playerLogin',change)
 await call('start',{game,id:randomUUID(),level:0},restored.cookie,409)
 await manage('revoke',{member:players[0].id})
 await call('playerLogin',account,'',401)
 const future=(await manage('cohort',{name:'Future',starts:'2099-01-01'})).id
 const other=await add(50,future)
 assert.deepEqual((await call('board',{},other.cookie)).data,[])
 await call('start',{game,level:0,id:randomUUID()},other.cookie,403)
 await manage('assign',{game,enabled:true,release:today,cohort:future})
 await call('start',{game,level:0,id:randomUUID()},other.cookie)
 await call('me',{},cookie,403)
})
