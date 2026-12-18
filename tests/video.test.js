import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {makeServer} from '../server/main.js'
test('private video requires a valid session even when seeking',async t=>{
  let calls=0
  const server=makeServer({
    rpc:async(op,{session})=>op==='report'?{members:[{active:true,name:'test',cohort:'one'}],attempts:[],assignments:[]}:
      session===createHash('sha256').update('valid').digest('hex')&&{name:'test'},
    resources:async()=>calls?{'resource-1-1':{enabled:false}}:{},
    lesson:async range=>{
      calls++
      assert.equal(range,'bytes=1-2')
      return new Response('ok',{status:206,headers:{'Content-Range':'bytes 1-2/5'}})
    }
  },'http://localhost')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port+'/remind/play/videos/week-1-1.mp4'
  const get=cookie=>fetch(url,{headers:{cookie,range:'bytes=1-2'}})
  assert.equal((await get('')).status,401)
  assert.equal((await get('remind=expired')).status,403)
  assert.equal(calls,0)
  const r=await get('remind=valid')
  assert.equal(r.status,206)
  assert.equal(await r.text(),'ok')
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  t.mock.timers.tick(5100)
  assert.equal((await get('remind=valid')).status,403)
  assert.match(r.headers.get('cache-control'),/no-store/)
})
