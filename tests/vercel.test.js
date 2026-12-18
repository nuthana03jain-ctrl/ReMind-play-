import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {makeServer} from '../server/main.js'

test('organiser access and logout across separate function instances',async t=>{
  let saved={}
  const db={login:async()=>true,organiserSession:async value=>value?(saved=value):saved}
  const origin='https://remind-play.vercel.app'
  async function instance(){
    const server=makeServer(db,origin)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    return 'http://127.0.0.1:'+server.address().port+'/remind/play/'
  }
  const a=await instance(),b=await instance()
  assert.match(await (await fetch(a)).text(),/connected.js/)
  const headers={origin,'content-type':'application/json'}
  const login=await fetch(a+'api/login',{method:'POST',headers,body:JSON.stringify({email:'example@example.com',password:'test'})})
  assert.equal(login.status,200)
  headers.cookie=login.headers.get('set-cookie').split(';')[0]
  const dashboard=base=>fetch(base+'admin/dashboard',{headers,redirect:'manual'})
  assert.equal((await dashboard(b)).status,200)
  assert.equal((await fetch(b+'api/admin/logout',{method:'POST',headers,body:'{}'})).status,200)
  assert.equal((await dashboard(a)).status,302)
})
