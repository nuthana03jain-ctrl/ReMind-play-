import {driveLibrary} from "./drive.js"
import {dayIST,playDate,schedule,normaliseReport,standings} from './rules.js'
import {createServer} from 'node:http'
import {Readable} from 'node:stream'
import {readFile} from 'node:fs/promises'
import {createHash,randomBytes,randomInt,timingSafeEqual} from 'node:crypto'
import {scoring} from './scoring.js'
import {localDatabase,supabase} from './database.js'
import {games,lessons} from '../remind/play/catalogue.js'

const root='/remind/play/'
const token=()=>randomBytes(32).toString('hex')
const hash=value=>createHash('sha256').update(value).digest('hex')
const html=await readFile(new URL('../remind/play/index.html',import.meta.url),'utf8')
function check(valid,status=400){
  if(!valid)throw Object.assign(Error('Invalid request'),{status})
}
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
function clean(value,max){
  check(typeof value==='string'&&value.length<=max&&/^[\p{L}\p{M}\p{N} .'’_-]+$/u.test(value)&&/\p{L}/u.test(value))
  return value.normalize('NFC').trim().replace(/ +/g,' ')
}
export function drivePreview(link){
  if(typeof link!=='string'||link.length>2048||!URL.canParse(link))return null
  const url=new URL(link)
  if(url.origin!=='https://drive.google.com'||url.username||url.password)return null
  const id=url.pathname==='/open'?url.searchParams.get('id'):
    /^\/file\/d\/([\w-]+)(?:\/(?:view|preview))?\/?$/.exec(url.pathname)?.[1]
  const key=url.searchParams.get('resourcekey')
  if(!id||!/^[-\w]{10,200}$/.test(id)||(key!==null&&!/^[-\w]{1,200}$/.test(key)))return null
  return 'https://drive.google.com/file/d/'+id+'/preview'+(key?'?resourcekey='+key:'')
}
export function makeServer(db,origin,drive=driveLibrary(process.env)){
  const library=()=>shared('drive',async()=>{
    try{
      const timeout=AbortSignal.timeout(5500)
      return await Promise.race([drive.index(),new Promise((_,reject)=>{
        timeout.onabort=()=>reject(Error('Drive timeout'))
      })])
    }catch{
      console.error('ReMind could not read the shared Drive folder')
      return null
    }
  },60000)
  // Only share programme reads. Session checks always go to the database.
  const reads=new Map()
  function shared(key,read,ttl=0){
    const entry=reads.get(key)
    if(entry&&entry.until>Date.now())return entry.value
    const next={until:Infinity}
    next.value=read().then(value=>{
      next.until=Date.now()+ttl
      return value
    },err=>{
      if(reads.get(key)===next)reads.delete(key)
      throw err
    })
    reads.set(key,next)
    return next.value
  }
  const report=()=>shared('report',async()=>normaliseReport(await db.rpc('report',{})))
  async function resources(cohort,admin=false){
    const [dates,videoIndex]=await Promise.all([shared(cohort,()=>db.resources(cohort),5000),drive?library():null])
    const today=dayIST(Date.now())
    return lessons.flatMap((lesson,index)=>[1,3,5].map(day=>{
      const week=index+1,game='resource-'+week+'-'+day
      const title=day===5?'Worksheet · '+lesson.title:(lesson.videoTitles?.[day===1?0:1]??'Video '+(day===1?1:2))
      const link=!drive&&day!==5&&drivePreview(dates[game]?.link)
      const ready=!!link||day===5||(drive?!!videoIndex?.has(game):week===1&&day===1)
      const item=dates[game]??{enabled:ready&&(day===5||!drive),date:null}
      const open=ready&&item.enabled&&(!item.date||item.date<=today)
      return {game,week,day,title:item.title||title,ready,resource:true,enabled:item.enabled,date:item.date,
        ...(day!==5?{description:item.description??(item.title&&item.title!==title?'':lesson.videoDescriptions?.[day===1?0:1]??'')}:{}),
        ...(admin&&videoIndex?.issues?.has(game)?{driveIssue:videoIndex.issues.get(game)}:{}),
        open,...(link?{linked:true,...(admin||open?{link}:{})}:{})}
    }))
  }
  async function participantResources(profile,report){
    const matches=report.members.filter(m=>m.active&&m.name===profile.name)
    check(matches.length===1,403)
    return resources(matches[0].cohort)
  }
  const secure=origin.startsWith('https://')
  const admins=new Map(),rates=new Map()
  // One recent run per session. Supabase still checks ownership and status on finish.
  const recent=new Map()
  const starting=new Set()
  const finishing=new Map()
  const accessChanges=new Set()
  async function serialAccess(id,fn){
    check(!accessChanges.has(id),409)
    accessChanges.add(id)
    try{return await fn()}finally{accessChanges.delete(id)}
  }
  function limit(key,count){
    const now=Date.now()
    if(rates.size>10000)for(const [k,v] of rates)if(v.until<=now)rates.delete(k)
    if(!rates.has(key)||rates.get(key).until<=now)rates.set(key,{n:0,until:now+60000})
    check(++rates.get(key).n<=count,429)
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-src https://drive.google.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    const json=(value,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(value))
    }
    let stage='request'
    try{
      const path=new URL(req.url,origin).pathname
      if(req.method==='GET'&&(path==='/'||path===root.slice(0,-1))){
        res.writeHead(302,{Location:root+new URL(req.url,origin).search})
        return res.end()
      }
      check(path.startsWith(root),404)
      const file=path.slice(root.length)
      const cookies=Object.fromEntries((req.headers.cookie||'').split('; ').map(x=>x.split('=')))
      const session=hash(cookies.remind||'')
      const admin=hash(cookies.organiser||'')
      const organiser=cookies.organiser?.split('.')[0]
      const owner=organiser==='owner'
      let authorised=false
      if((owner||uuid(organiser))&&(file.startsWith('admin')||file.startsWith('api/admin/'))){
        const saved=db.organiserSession?await db.organiserSession(undefined,organiser):admins.get(admin)
        authorised=saved?.id===organiser&&saved.digest===admin&&saved.expires>Date.now()&&(owner||await db.staffActive(organiser))
      }
      const cookie=(key,value,ttl)=>res.appendHeader('Set-Cookie',key+'='+value+'; HttpOnly; SameSite=Lax; Path='+root+'; Max-Age='+ttl+(secure?'; Secure':''))
      if(req.method==='GET'){
        if(file==='admin' || file==='admin/'){
          res.writeHead(302,{Location:root+(authorised?'admin/dashboard':'admin/login')})
          return res.end()
        }
        if(file==='admin/dashboard'&&!authorised){
          res.writeHead(302,{Location:root+'admin/login'})
          return res.end()
        }
        const preview=/^admin\/preview-([1-6])-([12])\.mp4$/.exec(file)
        const video=preview||/^videos\/week-([1-6])-([12])\.mp4$/.exec(file)
        if(video){
          const slot='resource-'+video[1]+'-'+(2*video[2]-1)
          if(preview)check(authorised,403)
          else{
            check(cookies.remind,401)
            const [member,data]=await Promise.all([db.rpc('me',{session}),report()])
            check(member,403)
            const slots=await participantResources(member,data)
            check(slots.some(a=>a.game===slot&&a.open&&!a.linked),403)
          }
          const id=drive&&(await library())?.get(slot)
          check(drive?id:slot==='resource-1-1'&&db.lesson,404)
          const range=req.headers.range
          check(!range||/^bytes=(?:\d+-\d*|-\d+)$/.test(range),416)
          const media=drive?await drive.stream(id,range):await db.lesson(range)
          if(!media.ok){
            await media.body?.cancel()
            res.writeHead(media.status===416?416:404)
            return res.end()
          }
          for(const name of ['content-range','content-length','accept-ranges']){
            const value=media.headers.get(name)
            if(value)res.setHeader(name,value)
          }
          res.writeHead(media.status,{'Content-Type':'video/mp4','Cross-Origin-Resource-Policy':'same-origin'})
          const stream=Readable.fromWeb(media.body)
          res.on('close',()=>stream.destroy())
          return stream.on('error',()=>res.destroy()).pipe(res)
        }
        const isPage=['admin/dashboard','admin/login',''].includes(file)
        check(isPage||/^(access\.js|app\.js|catalogue\.js|connected\.js|admin\.js|logo\.svg|style\.css|fonts\/(?:inter|fraunces)\.woff2|photos\/[a-zA-Z]+\.webp)$/.test(file),404)
        if(file.startsWith('photos/'))res.setHeader('Cache-Control','private, max-age=86400')
        const mime={woff2:"font/woff2",js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}
        res.setHeader('Content-Type',isPage?'text/html; charset=utf-8':mime[file.split('.').pop()])
        if(!file&&process.env.PRACTICE_PREVIEW==='1'&&new URL(req.url,origin).searchParams.get('access')!=='participant')return res.end(html)
        if(!file)return res.end(html.replace('src="app.js','src="connected.js').replace('<html ','<html data-online="true" ').replace('Demo mode · Progress is stored on this browser only.','ReMind · Private participant access'))
        if(isPage)return res.end(await readFile(new URL('./admin.html',import.meta.url)))
        return res.end(await readFile(new URL('../remind/play/'+file,import.meta.url)))
      }
      check(req.method==='POST'&&file.startsWith('api/'),404)
      check(req.headers.origin===origin&&req.headers['content-type']==='application/json',403)
      let raw=''
      // Vercel can parse JSON before invoking the Node handler.
      if(req.body!==undefined){
        raw=typeof req.body==='string'?req.body:JSON.stringify(req.body)
        check(raw.length<=48000,413)
      }else{
        req.setEncoding('utf8')
        for await(const part of req){raw+=part;check(raw.length<=48000,413)}
      }
      const body=JSON.parse(raw)
      check(body&&typeof body==='object')
      const op=file.slice(4)
      const rpc=async(action,data={})=>{
        const result=await db.rpc(action,data)
        if(!['me','board','attempt'].includes(action))reads.delete('report')
        check(result!==null,403)
        return result
      }
      const participant=async()=>schedule(...await Promise.all([rpc('me',{session}),report()]))
      const username=typeof body.username==='string'?body.username.trim().replace(/ +/g,' ').toLowerCase():''
      const validName=/^[a-z][a-z0-9_ -]{2,29}$/.test(username)
      if(op==='ownerRecovery'&&db.ownerRecovery){
        limit('recover',3)
        check(username==='nuthana')
        await db.ownerRecovery(origin+root+'admin/login')
        return json({ok:true})
      }
      if(op==='resetOrganiser'&&db.resetOrganiser){
        limit('reset:'+req.socket.remoteAddress,6)
        check(username==='nuthana'&&typeof body.code==='string'&&/^\d{6,10}$/.test(body.code))
        check(typeof body.password==='string'&&body.password.length>=10&&Buffer.byteLength(body.password)<=72)
        const id=await db.resetOrganiser(username,body.code,body.password).catch(()=>false)
        if(!id)return json({error:'Check the username and code. If it expired, request a new code.'},400)
        if(db.organiserSession)await db.organiserSession({expires:0},id)
        for(const [k,v] of admins)if(v.id===id)admins.delete(k)
        return json({ok:true})
      }
      // Existing Supabase recovery templates may still send a password reset link.
      if(op==='reset'&&db.reset){
        limit('reset',10)
        check(typeof body.access==='string'&&/^[\w-]+\.[\w-]+\.[\w-]+$/.test(body.access))
        check(typeof body.password==='string'&&body.password.length>=10&&Buffer.byteLength(body.password)<=72)
        check(await db.reset(body.access,body.password).catch(()=>false),400)
        if(db.organiserSession)await db.organiserSession({expires:0},'owner')
        admins.clear()
        return json({ok:true})
      }
      if(op==='login'){
        limit('login:'+req.socket.remoteAddress,10)
        check(validName&&typeof body.password==='string'&&body.password.length>0&&body.password.length<=256)
        const id=db.authenticate?await db.authenticate(username,body.password).catch(()=>false):
          username==='nuthana'&&await db.login(username,body.password)&&'owner'
        if(!id)return json({error:'Check your username and password.'},401)
        for(const [k,v] of admins)if(v.expires<=Date.now())admins.delete(k)
        const nonce=id+'.'+token()
        const saved={digest:hash(nonce),expires:Date.now()+3600000,id}
        if(db.organiserSession)await db.organiserSession(saved,id)
        else admins.set(saved.digest,saved)
        cookie('organiser',nonce,3600)
        return json({ok:true})
      }
      if(op.startsWith('admin/')){
        check(authorised,401)
        const action=op.slice(6)
        if(action==='logout'){
          if(db.organiserSession)await db.organiserSession({expires:0},organiser)
          admins.delete(admin)
          cookie('organiser','',0)
          return json({ok:true})
        }
        if(action==='team'||action==='staffPassword'||action==='disableStaff'){
          check(owner,403)
          if(action==='team')return json(await db.team())
          if(action==='staffPassword'){
            check(validName&&username!=='nuthana')
            limit('setup:'+username,4)
            const found=(await db.team()).find(u=>u.name===username)
            if(found&&!found.active)return json({error:'This username was revoked. Choose a new username.'},409)
            if(found&&!body.id)return json({error:'Username already exists. Select Change password below.'},409)
            if(body.id)check(found&&found.id===body.id&&uuid(body.id),409)
            const password=body.password
            if(typeof password!=='string'||password.trim().length<10||Buffer.byteLength(password)>72)
              return json({error:'Use at least 10 characters and at most 72 bytes.'},400)
            await db.staffPassword(username,password,found?.id)
            if(found){
              if(db.organiserSession)await db.organiserSession({expires:0},found.id)
              for(const [key,value] of admins)if(value.id===found.id)admins.delete(key)
            }
            return json({ok:true})
          }
          check(uuid(body.id)&&await db.disableStaff(body.id),403)
          return json({ok:true})
        }
        if(action==='report'){
          const data={...await report(),owner}
          if(data.cohorts.length&&db.progress){
            try{data.done=await db.progress(data.cohorts[0].id)}
            catch{data.done=null}
          }
          data.driveStatus=!drive?'unconfigured':await library()?'connected':'unavailable'
          data.resources=data.cohorts.length?await resources(data.cohorts[0].id,true):[]
          return json(data)
        }
        if(action==='videoTitle'||action==='resource'){
          if(body.description!==undefined)
            check(typeof body.description==='string'&&body.description.length<=300&&/^resource-[1-6]-[13]$/.test(body.game))
        }
        if(action==='videoTitle'){
          check(uuid(body.cohort)&&typeof body.game==='string'&&/^resource-[1-6]-[13]$/.test(body.game))
          check(typeof body.title==='string'&&body.title.trim()&&body.title.length<=120)
          check((await report()).cohorts[0]?.id===body.cohort,403)
          return await serialAccess(body.cohort,async()=>{
            const dates=await db.resources(body.cohort)
            const current=dates[body.game]??{enabled:!drive&&body.game==='resource-1-1',date:null}
            dates[body.game]={...current,title:body.title.trim()}
            if(body.description!==undefined)dates[body.game].description=body.description.trim()
            await db.resources(body.cohort,dates)
            reads.delete(body.cohort)
            return json({ok:true})
          })
        }
        if(action==='resource'){
          check(uuid(body.cohort)&&typeof body.enabled==='boolean'&&/^resource-[1-6]-[135]$/.test(body.game))
          check((await report()).cohorts[0]?.id===body.cohort,403)
          const date=playDate(body.release)
          check(date||!body.enabled)
          return await serialAccess(body.cohort,async()=>{
            const dates=await db.resources(body.cohort)
            const entry={...dates[body.game],enabled:body.enabled,date}
            if(body.link!==undefined){
              check(!body.game.endsWith('-5'))
              if(body.link===''){
                delete entry.link
                if(typeof body.title==='string'&&body.title.trim()&&body.title.length<=120)entry.title=body.title.trim()
              }else{
                entry.link=drivePreview(body.link)
                check(entry.link&&typeof body.title==='string'&&body.title.trim()&&body.title.length<=120)
                entry.title=body.title.trim()
              }
            }
            dates[body.game]=entry
            if(body.description!==undefined)dates[body.game].description=body.description.trim()
            await db.resources(body.cohort,dates)
            reads.delete(body.cohort)
            return json({ok:true})
          })
        }
        if(action==='cohort'){
          check(/^\d{4}-\d{2}-\d{2}$/.test(body.starts))
          return json(await rpc(action,{name:clean(body.name,60),starts:body.starts}))
        }
        if(action==='assign'){
          check(uuid(body.cohort)&&typeof body.enabled==='boolean'&&games.some(g=>g.id===body.game)&&playDate(body.release))
          return json(await rpc(action,{cohort:body.cohort,game:body.game,enabled:body.enabled,release:new Date(body.release).toISOString()}))
        }
        if(action==='resetCode'){
          check(uuid(body.member))
          return await serialAccess(body.member,async()=>{
            const member=(await report()).members.find(m=>m.id===body.member&&m.active)
            check(member,403)
            const minute=Math.floor(Date.now()/60000)
            const code=String(minute%100).padStart(2,'0')+String(randomInt(10000000000)).padStart(10,'0')
            // A separate namespace prevents a reset code from acting as an invitation.
            await rpc('reissue',{member:member.id,invite:hash('reset:'+member.id+':'+minute+':'+code)})
            return json({code})
          })
        }
        if(action==='revoke'){
          check(uuid(body.member))
          return await serialAccess(body.member,async()=>json(await rpc(action,{member:body.member})))
        }
        check(action==='invite'||action==='reissue')
        const invite=token()
        const data=action==='invite'?{cohort:body.cohort,name:clean(body.name,30)}:{member:body.member}
        check(uuid(data.cohort||data.member))
        const saved=await rpc(action,{...data,invite:hash(invite)})
        return json({...saved,link:origin+root+'#invite='+invite})
      }
      if(['register','playerLogin','setPassword','resetPlayer'].includes(op)){
        limit('players:'+req.socket.remoteAddress,120)
        const password=body.password
        if(typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)
          return json({error:'Use at least 8 characters and at most 72 bytes for your password.'},400)
        const name=clean(body.name,30)
        limit((op==='resetPlayer'?'reset:':'name:')+hash(name.toLowerCase()),8)
        stage='programme'
        const data=await report()
        if(data.cohorts.length!==1)return json({error:'The organiser needs to finish setting up the programme.'},409)
        const cohort=data.cohorts[0].id
        const member=data.members.find(m=>m.cohort===cohort&&m.name.toLowerCase()===name.toLowerCase())
        const secret=token()
        const open=async()=>{
          stage='session'
          const id=token()
          await rpc('claim',{invite:hash(secret),session:hash(id)})
          cookie('remind',id,49*86400)
          cookie('playerLogin','1',49*86400)
          return json({ok:true})
        }
        if(op==='resetPlayer'){
          const invalid=()=>json({error:'Check your name and code, or ask your organiser for a new code.'},400)
          const code=String(body.code||'').replace(/[ -]/g,'')
          if(!member?.active||!/^\d{12}$/.test(code))return invalid()
          const now=Math.floor(Date.now()/60000)
          const age=(now%100-Number(code.slice(0,2))+100)%100
          if(age>=15)return invalid()
          const minute=now-age
          return await serialAccess(member.id,async()=>{
            const temporary=hash(token())
            // Claim consumes the code atomically across Vercel instances.
            const claimed=await db.rpc('claim',{invite:hash('reset:'+member.id+':'+minute+':'+code),session:temporary})
            if(!claimed)return invalid()
            await rpc('logout',{session:temporary})
            if(!await db.changePlayerPassword(member.id,password))
              return json({error:'No password account found. Contact your organiser.'},409)
            return json({ok:true})
          })
        }
        if(op==='setPassword'){
          const profile=await participant()
          check(member?.active&&profile.name===member.name,403)
          // Creation only. Never overwrite a password using a session cookie.
          await db.registerPlayer(member.id,password)
          cookie('playerLogin','1',49*86400)
          return json({ok:true})
        }
        if(op==='register'){
          if(member)return json({error:'That name is taken. Sign in or choose another display name.'},409)
          stage='registration'
          const {id}=await rpc('invite',{cohort,name,invite:hash(secret)})
          stage='account'
          try{await db.registerPlayer(id,password)}
          catch(err){
            await rpc('revoke',{member:id})
            throw err
          }
          return await open()
        }
        const denied=()=>json({error:'Check your display name and password or contact the organiser.'},401)
        stage='authentication'
        if(!member?.active||!await db.playerLogin(member.id,password).catch(err=>{
          if(err.upstreamStatus===400||err.upstreamStatus===422)return false
          throw err
        }))return denied()
        return await serialAccess(member.id,async()=>{
          // Re-check after authentication so a concurrent revocation always wins.
          if(!(await report()).members.some(m=>m.id===member.id&&m.active))return denied()
          stage='renewal'
          await rpc('reissue',{member:member.id,invite:hash(secret)})
          return open()
        })
      }
      if(op==='claim'){
        limit('claim:'+req.socket.remoteAddress,100)
        check(typeof body.invite==='string'&&/^[a-f0-9]{64}$/.test(body.invite))
        const id=token()
        await rpc('claim',{invite:hash(body.invite),session:hash(id)})
        cookie('remind',id,49*86400)
        cookie('playerLogin','',0)
        return json({ok:true})
      }
      check(cookies.remind,401)
      limit('api:'+session,180)
      if(op==='logout'){cookie('remind','',0);cookie('playerLogin','',0)}
      if(op==='me'){
        const [member,data]=await Promise.all([rpc('me',{session}),report()])
        const profile=schedule(member,data)
        if(!profile.listed){
          await rpc('listing',{session,listed:true})
          profile.listed=true
        }
        const resources=await participantResources(profile,data)
        return json({...profile,resources,needsPassword:!cookies.playerLogin})
      }
      if(op==='completeResource'){
        const {week,day}=body
        check(Number.isInteger(week)&&week>=1&&week<=6&&[1,3,5].includes(day))
        const [profile,data]=await Promise.all([rpc('me',{session}),report()])
        const slots=await participantResources(profile,data)
        check(slots.some(a=>a.week===week&&a.day===day&&a.open),403)
        const member=data.members.find(m=>m.active&&m.name===profile.name)
        await db.markDone(member.cohort,member.id+'-'+week+'-'+day)
        return json({ok:true})
      }
      if(op==='worksheet'){
        const slots=await participantResources(await rpc('me',{session}),await report())
        check(slots.some(a=>a.week===body.week&&a.day===5&&a.open),403)
        return json({tasks:lessons[body.week-1].tasks})
      }
      if(op==='logout')return json(await rpc(op,{session}))
      if(op==='board'){
        const board=await rpc('board',{session})
        return json(board.length?standings(board,await report()):[])
      }
      const id=body.id
      check(uuid(id))
      if(op==='start'){
        const game=games.find(g=>g.id===body.game)
        check(game&&Number.isInteger(body.level)&&body.level>=0&&body.level<(['colour-confusion','mystery-room'].includes(game.id)?2:3))
        // Only one session is active per member. Guard concurrent tabs even
        // on an installation awaiting the database trigger.
        const key=session+':'+game.id
        check(!body.previous&&!starting.has(key),409)
        starting.add(key)
        try{
          const profile=await participant()
          if(profile.records[game.id]==='Completed')return json({error:'You have already played this game.',record:profile.records[game.id]},409)
          if(!profile.available.includes(game.id))return json({error:'This game is currently locked.',closed:true},403)
          if(!profile.available.includes(game.id))return json({error:'This game is only available on its scheduled date.',closed:true},403)
          const a=await rpc('start',{session,id,game:game.id,level:body.level,seed:randomInt(1,2147483647)})
          check(a.game===game.id&&a.level===body.level,409)
          if(recent.size>=500)recent.delete(recent.keys().next().value)
          recent.set(session,a)
          return json({id,seed:a.seed})
        }finally{starting.delete(key)}
      }
      if(op==='abandon'){await rpc(op,{session,id});return json({ok:true})}
      check(op==='finish',404)
      const cached=recent.get(session)
      let a=cached?.id===id?cached:await rpc('attempt',{session,id})
      if(a.status==='started'){
        // A second, older open attempt cannot replace a completed score.
        const key=session+':'+a.game
        const pending=finishing.get(key)
        if(pending){
          check(pending.id===id,409)
          a=await pending.result
        }else{
          const moves=body.moves
          check(Array.isArray(moves)&&moves.length>0&&moves.length<=1200)
          const result=(async()=>{
            const points=await verify(a,moves)
            // Only this member's completion history is needed, not a full cohort report.
            const profile=await participant()
            if(profile.records[a.game]==='Completed')return rpc('attempt',{session,id})
            return rpc('finish',{session,id,points})
          })()
          finishing.set(key,{id,result})
          try{a=await result}finally{finishing.delete(key)}
        }
      }
      if(recent.get(session)?.id===id)recent.delete(session)
      check(a.status==='completed',409)
      return json({points:a.points,ms:a.ms})
    }catch(err){
      if(err.code==='P1002')return json({error:'This game is closed.',closed:true},403)
      const status=err.status||(['23505','P1001'].includes(err.code)?409:err instanceof SyntaxError?400:503)
      if(status===503){
        const upstream=Number(err.upstreamStatus)||0
        console.error('ReMind service failure',{stage,upstream})
        if(upstream===429)return json({error:'Too many requests. Please wait a minute and try again.'},429)
        return json({error:'Service unavailable. Please retry. ('+stage+'-'+upstream+')'},503)
      }
      json({error:({401:'Sign in again.',403:'Access unavailable. Check your sign-in or game date.',409:'Already in use or no longer available.',422:'The game could not be verified.',429:'Please wait a minute and try again.',503:'Service unavailable. Please retry.'})[status]||'Check your details and try again.'},status)
    }
  })
  const verify=scoring(server)
  return server
}

if(import.meta.main){
  const port=Number(process.env.PORT||3001)
  const origin=process.env.APP_ORIGIN||process.env.RENDER_EXTERNAL_URL||'http://127.0.0.1:'+port
  const local=process.env.LOCAL_TEST==='1'
  if(new URL(origin).origin!==origin||(!origin.startsWith('https://')&&origin!=='http://127.0.0.1:'+port))throw Error('Use HTTPS or the loopback test origin')
  let db
  if(local){
    const key=process.env.LOCAL_ADMIN_KEY
    if(!key||key.length<32||origin!=='http://127.0.0.1:'+port)throw Error('Local mode requires a long temporary key and loopback')
    db=await localDatabase(process.env.LOCAL_DATA)
    db.login=async(_,password)=>timingSafeEqual(Buffer.from(hash(key)),Buffer.from(hash(password)))
  }else db=supabase(process.env)
  makeServer(db,origin).listen(port,local?'127.0.0.1':process.env.HOST||'127.0.0.1',()=>console.log('ReMind server ready on port',port))
}
