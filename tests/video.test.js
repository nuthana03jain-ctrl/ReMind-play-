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

import {driveLibrary} from '../server/drive.js'
test('Drive serves only unique, downloadable, released lessons through the private player',async t=>{
  let streams=0
  const drive=driveLibrary({REMIND_DRIVE_FOLDER_ID:'root',REMIND_DRIVE_CREDENTIALS:'mock'},async(url,options)=>{
    const params=new URL(url).searchParams
    if(!params.has('q')&&!params.has('alt'))return Response.json({mimeType:'application/vnd.google-apps.folder',capabilities:{canListChildren:true}})
    if(params.get('alt')==='media'){
      streams++
      assert.match(url,/\/lesson\?/)
      assert.equal(options.headers.Range,'bytes=1-2')
      return new Response('ok',{status:206})
    }
    const video={id:'lesson',name:'Video 2.mp4',mimeType:'video/mp4',capabilities:{canDownload:true}}
    const duplicate={...video,name:'Video 1.mp4'}
    return Response.json({files:params.get('q').startsWith("'root'")?
      [{id:'folder',name:'Week 6',mimeType:'application/vnd.google-apps.folder'}]:
      [video,duplicate,duplicate]})
  },async()=>({}))
  assert.deepEqual([...(await drive.index()).keys()],['resource-6-3'])
  assert.match((await drive.index()).issues.get("resource-6-1"),/Multiple copies/)
  let enabled=false
  const organiser="owner.test"
  const server=makeServer({
    rpc:async op=>op==='report'?{members:[{active:true,name:'test',cohort:'one'}],attempts:[],assignments:[]}:{name:'test'},
    organiserSession:async()=>({id:'owner',digest:createHash('sha256').update(organiser).digest('hex'),expires:Date.now()+60000}),
    resources:async()=>({'resource-6-3':{enabled}})
  },'http://localhost',drive)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const get=n=>fetch('http://127.0.0.1:'+server.address().port+'/remind/play/videos/week-6-'+n+'.mp4',
    {headers:{cookie:'remind=valid',range:'bytes=1-2'}})
  assert.equal((await get(2)).status,403)
  const preview=cookie=>fetch('http://127.0.0.1:'+server.address().port+'/remind/play/admin/preview-6-2.mp4',{headers:{cookie,range:'bytes=1-2'}})
  assert.equal((await preview('remind=valid')).status,403)
  assert.equal((await preview('organiser=owner.invalid')).status,403)
  assert.equal(await (await preview('organiser='+organiser)).text(),'ok')
  assert.equal((await get(2)).status,403)
  enabled=true
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  t.mock.timers.tick(5100)
  assert.equal((await get(1)).status,403)
  const response=await get(2)
  assert.equal(response.status,206)
  assert.equal(await response.text(),'ok')
  assert.equal(streams,2)
})

import {drivePreview} from '../server/main.js'
test('Drive previews keep resource keys and reject folders and unrelated hosts',()=>{
  const base='https://drive.google.com/file/d/1234567890abc'
  assert.equal(drivePreview(base+'/view?usp=sharing&resourcekey=0-abc'),base+'/preview?resourcekey=0-abc')
  assert.equal(drivePreview('https://drive.google.com/open?id=1234567890abc'),base+'/preview')
  for(const url of [base.replace('.com','.com.example'),base.replace('/file/d','/drive/folders'),base+'/view?resourcekey=%22',null])
    assert.equal(drivePreview(url),null)
})

test('Drive identifies blocked, missing and ambiguous lessons despite case and spacing',async()=>{
  const folder={name:' week  1 ',id:'one',mimeType:'application/vnd.google-apps.folder'}
  const video={name:'VIDEO  1.MP4 ',id:'lesson',mimeType:'video/mp4',capabilities:{canDownload:true}}
  const drive=driveLibrary({REMIND_DRIVE_FOLDER_ID:'root',REMIND_DRIVE_CREDENTIALS:'mock'},async url=>{
    const q=new URL(url).searchParams.get('q')
    if(!q)return Response.json({...folder,capabilities:{canListChildren:true}})
    return Response.json({files:q.startsWith("'root'")?[folder]:[video,{...video,name:'Video 2.mp4',capabilities:{canDownload:false}}]})
  },async()=>({}))
  const index=await drive.index()
  assert.equal(index.get('resource-1-1'),'lesson')
  assert.match(index.issues.get('resource-1-3'),/blocks/)
  assert.match(index.issues.get('resource-2-1'),/folder/)
})
