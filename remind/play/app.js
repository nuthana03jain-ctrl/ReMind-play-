import {score100,games,levels,objects,inks,groceries,sceneDetails,connections,sequences,wordBank,rooms,lessons} from './catalogue.js?v=benefits-1'

export function mount(document,options={}){
const {attempt,api,profile}=options
const online=!!api
let practice=false
let seed,active,moves=[],verified=null,busy=false
// Keep the scored shuffle size stable so in-flight moves still verify.
let picturePool=objects
const picturePath=item=>'photos/'+(item==='Camera'?'Blossom':item)+'.webp'
const random=()=>seed===undefined?Math.random():(seed=seed*16807%2147483647)/2147483647
const waitForFlip=attempt?fn=>fn():setTimeout
let retryAction
function request(message,operation,onSuccess){
  if(busy)return
  busy=true
  show(`<section class="panel" role="status">${message}</section>`)
  operation().then(data=>{
    busy=false
    retryAction=null
    onSuccess(data)
  },error=>{
    busy=false
    if(online&&error.closed){
      show(`<section class="panel"><p>This game is closed. Refresh to see the latest dates.</p>${primary('Refresh activities','refresh')}</section>`)
      return
    }
    if(online&&error.record&&game){
      records[game.id]=error.record
      return home()
    }
    retryAction=()=>request(message,operation,onSuccess)
    show(`<section class="panel"><h2>Let’s try again</h2><p role="alert"></p><div class="actions">${primary('Retry','retry')}${button('Activities','exit')}</div></section>`)
    app.querySelector('[role=alert]').textContent=error.message
  })
}
const boardKey='remind-local-scores-v5'
let results=[]
try{
  const saved=online||attempt?[]:JSON.parse(localStorage.getItem(boardKey))
  if(!online&&!attempt&&saved===null){
    const old=JSON.parse(localStorage.getItem('remind-local-scores-v4'))
    if(Array.isArray(old))localStorage.setItem(boardKey,JSON.stringify(old.map(r=>({...r,points:score100(r.id,r.level,r.points)}))))
  }
  const entries=saved??JSON.parse(localStorage.getItem(boardKey))
  if(Array.isArray(entries))results=entries.filter(r=>r && typeof r.player==='string' &&
    Number.isInteger(r.points) && r.points>=0 && r.points<=100 && Number.isFinite(r.ms) && r.ms>=0)
}catch{}
const modes=g=>g.id==='mystery-room'?rooms.map(row=>row[0]):defaultModes(g)
const defaultModes=g=>g.id==='colour-confusion'?['Ink colour','Count words (colour-free)']:levels
const duration=ms=>(ms/1000).toFixed(2)+' s'
const safeName=value=>{
  const name=String(value||'').normalize('NFC').trim().replace(/\s+/gu,' ')
  return name.length<=30 && /\p{L}/u.test(name) && /^[\p{L}\p{M}\p{N} .'’_-]+$/u.test(name)?name:''
}
const compare=(a,b)=>b.points-a.points||a.ms-b.ms
const nameKey='remind-player-v1'
let player='',started,elapsed,rewards
try{player=online?safeName(profile.name):safeName(localStorage.getItem(nameKey))}catch{}
function recordSuccess(clean){
  rewards.points+=clean?10:6
  if(clean && rewards.previous)rewards.points+=2
  rewards.previous=clean
  state.retried=false
}
function tryAgain(message){
  state.retried=true
  feedback(message)
}
function beginRun(){
  rewards={points:0,previous:false}
  started=performance.now()
  elapsed=null
}
function stopClock(){
  elapsed??=performance.now()-started
}
const confetti=document.querySelector('#confetti')
function celebrate(){
  if(attempt)return
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  confetti.replaceChildren()
  for(let i=0;i<54;i++){
    const piece=document.createElement('i')
    piece.style.left=Math.random()*100+'%'
    piece.style.background=['#ecae42','#913458','#388976','#dd6483','#975cba'][i%5]
    confetti.append(piece)
    const drift=Math.random()*180-90
    const animation=piece.animate([
      {transform:'translateY(-20px)'},
      {transform:`translate(${drift}px,105vh) rotate(${360+Math.random()*540}deg)`}
    ],{duration:1050+Math.random()*700,delay:Math.random()*240,easing:'ease-in'})
    animation.onfinish=()=>piece.remove()
  }
}
function saveRun(){
  stopClock()
  const points=score100(game.id,level,rewards.points)
  const entry={id:game.id,level,player,points,ms:Math.max(10,Math.round(elapsed/10)*10)}
  const previous=results.find(r=>r.id===game.id&&r.level===level&&r.player.toLowerCase()===player.toLowerCase())
  if(!previous||compare(entry,previous)<0){
    results=results.filter(r=>r!==previous).concat(entry)
    try{localStorage.setItem(boardKey,JSON.stringify(results))}catch{
      document.querySelector('footer').textContent='Demo mode · Scores last until you refresh.'
    }
  }
  return `<p class="summary">${player}, you earned ${points} points!</p>`
}
function overallStandings(scope){
  const players=new Map()
  for(const run of results){
    const name=safeName(run.player)
    if(!name||!scope.some(g=>g.id===run.id))continue
    const key=name.toLowerCase()
    if(!players.has(key))players.set(key,{name,best:new Map()})
    const {best}=players.get(key)
    const previous=best.get(run.id)
    if(!previous||compare(run,previous)<0)best.set(run.id,run)
  }
  return Array.from(players.values(),({name,best})=>{
    let points=0,ms=0
    for(const run of best.values()){
      points+=run.points
      ms+=run.ms
    }
    return {name,points,ms,count:best.size}
  }).sort(compare)
}
let weekly=false,boardRequest,boardUpdated=0
async function leaderboard(){
  const target=app.querySelector('.board-body')
  if(!target)return
  if(online&&Date.now()-boardUpdated>15000){
    try{
      boardRequest??=api('board').finally(()=>{boardRequest=null})
      const rows=await boardRequest
      if(!target.isConnected)return
      results=rows
      boardUpdated=Date.now()
    }catch{
      target.innerHTML=button('Retry','board')
      return
    }
  }
  const scope=weekly?games.slice((week-1)*2,week*2):games
  const rows=overallStandings(scope)
  const done=scope.filter(g=>records[g.id]==='Completed').length
  const label=weekly?'Week '+week:'All six weeks'
  const mine=rows.find(r=>r.name.toLowerCase()===player.toLowerCase())
  target.innerHTML=`<div class="progress">
    <strong>${label} · ${weekly?'200':'1,200'} points possible</strong>
    <div class="row"><span>${done} of ${scope.length} games completed</span><strong>${mine?.points??0} pts</strong></div>
    ${bar(done,scope.length)}</div>
    <div class="scores"><table aria-label="${label} leaderboard"><thead><tr><th aria-label="Initial"></th><th>Name</th><th>Points</th><th>Games</th><th>Time</th></tr></thead>
    <tbody>${rows.map(r=>`<tr class="${r===mine?'current':''}"><td><span class="initial" aria-hidden="true">${Array.from(r.name)[0].toUpperCase()}</span></td><td>${r.name}</td><td>${r.points}</td><td>${r.count}/${scope.length}</td><td>${duration(r.ms)}</td></tr>`).join('')}</tbody></table></div>
    ${rows.length?'':'<p>No games completed yet.</p>'}
    ${online?'':'<p class="small">Practice scores on this browser only.</p>'}`
}

const app=document.querySelector('main'), dialog=document.querySelector('dialog')
const profiles=new Map()
const profileKey=()=> 'remind-progress-v2:'+player.toLowerCase()
function loadProgress(){
  const key=profileKey()
  if(!profiles.has(key)){
    let saved={}
    try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
    profiles.set(key,saved)
  }
  records=profiles.get(key)
}
let records={},week=1,game,level=0,playing=false,round,total,timer,state
if(online){
  records=profile.records
  week=profile.week
  // Only refresh the library. Never interrupt an active game or save request.
  const checkDates=(force=false)=>{
    if(!busy&&!playing&&app.querySelector('.library')&&
      (force||new Date(Date.now()+19800000).toISOString().slice(0,10)!==profile.today)){
      api('me').then(next=>{
        if(busy||playing||!app.querySelector('.library'))return
        if(next.today===profile.today&&JSON.stringify(next.available)===JSON.stringify(profile.available)&&JSON.stringify(next.resources)===JSON.stringify(profile.resources)&&JSON.stringify(next.dates)===JSON.stringify(profile.dates)&&JSON.stringify(next.records)===JSON.stringify(records))return
        Object.assign(profile,next)
        records=profile.records
        week=profile.week
        home()
      }).catch(()=>{})
    }
  }
  const midnight=Date.parse(profile.today+'T00:00:00+05:30')+86400000
  if(midnight>Date.now())setTimeout(()=>{checkDates();setInterval(checkDates,86400000)},midnight-Date.now()+250)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDates(true)})
}
else if(!attempt)loadProgress()
if(!attempt){
  const requested=new URLSearchParams(window.location.search).get('week')
  if(/^[1-6]$/.test(requested))week=Number(requested)
}
function track(type){
  const id=game.id
  if(type==='game_completed') records[id]='Completed'
  else records[id]??='In progress'
  if(online||attempt)return
  try{localStorage.setItem(profileKey(),JSON.stringify(records))}
  catch{document.querySelector('footer').textContent='Demo mode · Storage unavailable. Progress lasts until you refresh.'}
  window.dispatchEvent(new CustomEvent(type,{detail:{id,level}}))
}
function shuffle(items){
  const a=[...items]
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
const pick=a=>shuffle(a)[0]
const button=(label,action,cls='',attributes='')=>`<button class="${cls}" data-action="${action}" ${attributes}>${label}</button>`
const primary=(label,action)=>button(label,action,'primary')
const bar=(value,max)=>`<progress aria-label="Progress" value="${value}" max="${max}"></progress>`
function show(html,keepPosition=false){
  if(warmLesson&&!html.includes('lesson-preview')){
    warmLesson.removeAttribute('src')
    warmLesson.load()
    warmLesson=null
  }
  app.innerHTML=html
  if(!attempt)document.querySelector('#board-jump').hidden=!app.querySelector('.board')
  if(!attempt)document.querySelector('#back').hidden=busy||!!app.querySelector('.programme')
  app.focus({preventScroll:true})
  if(!attempt&&!keepPosition)window.scrollTo(0,0)
}
const benefitNote=()=>`<div class="benefit-note"><strong>How this helps</strong><p>${game.benefit}</p></div>`
function popup(title,body,confirm){
  dialog.querySelector('.benefit-note')?.remove()
  dialog.querySelector('h2').textContent=title
  dialog.querySelector('p').textContent=body
  dialog.querySelector('.primary').hidden=!confirm
  dialog.querySelector('button').textContent=confirm?'Keep playing':'Got it'
  dialog.returnValue=''
  dialog.onclose=()=>{if(dialog.returnValue==='yes')confirm?.()}
  if(game&&!confirm)dialog.querySelector('p').insertAdjacentHTML('afterend',benefitNote())
  dialog.showModal()
}
document.querySelector('#help').onclick=()=>popup(game?'How to play':'About ReMind',game?.instructions||'Choose a week to watch a lesson, try a game or open a worksheet. You can explore the activities at your own pace.')
function exit(){
  if(busy)return
  if(!playing)return home()
  popup('Leave this activity?',online?'You can start fresh next time. Your progress in this game will reset.':'Your current round will be lost. You can start again anytime.',()=>{
    clearTimeout(timer)
    if(online&&!practice)api('abandon',{id:active}).catch(()=>{})
    if(!practice)track('game_abandoned')
    home()
  })
}
if(!attempt)document.querySelector('#back').onclick=exit
document.querySelector('#brand').onclick=e=>{e.preventDefault();exit()}
function activityAction(kind,title,action,href){
  const video=kind==='video'
  const label=video?'Watch video':'Play game'
  const icon=video
    ?'<circle cx="12" cy="12" r="9.5"/><path fill="currentColor" stroke="none" d="M10 7.5v9l7-4.5z"/>'
    :'<path d="M7 5h10c3 0 4 4 5 11 .4 3.4-2.4 4.5-4.5 2.2L15 15.5H9l-2.5 2.7C4.4 20.5 1.6 19.4 2 16 3 9 4 5 7 5Z"/><path d="M6 10.5h4M8 8.5v4M15 11.5h.2M18 9.5h.2"/>'
  const content=`<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">${icon}</svg>${label}`
  const aria=`aria-label="${label} — ${title}"`
  return href?`<a class="activity-action" href="${href}" ${aria}>${content}</a>`:button(content,action,'activity-action',aria)
}
function activityStatus(label='Locked',done=false){
  const icon=done?'<path d="M5 12l5 5 9-11"/>':
    '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 018 0v3M12 15v2"/>'
  return `<span class="activity-status${done?' done':''}"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">${icon}</svg>${label}</span>`
}
function lockedStatus(date){
  if(!date||date<=profile.today)return activityStatus()
  const when=new Date(date+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:date.slice(0,4)===profile.today?.slice(0,4)?undefined:'numeric',timeZone:'UTC'})
  return activityStatus('Opens '+when)
}
function card(g,i){
  const released=!online||profile.available.includes(g.id)
  const date=profile?.dates?.[g.id]
  const done=records[g.id]==='Completed'
  const action=done?`<div class="practice-actions">${activityStatus('Completed',true)}
    ${released?button('↻ Play again','practice:'+i,'activity-action rewatch',`aria-label="Play again — ${g.title} (practice only)"`):''}</div>`:released?activityAction('game',g.title,'open:'+i):lockedStatus(date)
  return `<article><div><div class="activity-kind">Game ${i%2+1}</div><h3>${g.title}</h3><p>${g.description}</p>
    <div class="meta">${g.minutes} min${released&&!done&&records[g.id]?' · In progress':''}</div></div>${action}</article>`
}
function lessonSource(i){
  if(online)return 'videos/week-'+week+'-'+(i+1)+'.mp4'
  return lessons[week-1].videos[i]
}
function videoSlot(i){
  return online&&profile.resources?.find(a=>a.week===week&&a.day===1+i*2)
}
function videoDescription(i){
  const text=videoSlot(i)?.description??lessons[week-1].videoDescriptions?.[i]
  if(!text)return ''
  const safe=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return `<p class="video-description">${safe}</p>`
}
function videoTitle(i){
  const slot=videoSlot(i)
  if(slot?.title)return slot.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  return lessons[week-1].videoTitles?.[i]??'Video '+(i+1)
}
function resourceLabel(day){
  if(!online)return ''
  const a=profile.resources?.find(slot=>slot.week===week&&slot.day===day)
  if(a?.open)return ''
  if(!a?.enabled||a.date>profile.today)return lockedStatus(a?.enabled?a.date:null)
  return activityStatus('Coming soon')
}
const watchedVideos=new Set()
function videoKey(i){
  return 'remind-watched:'+JSON.stringify([online?'member':'practice',player.toLowerCase(),week,i,lessonSource(i)])
}
function hasWatched(i){
  const key=videoKey(i)
  if(watchedVideos.has(key))return true
  try{return localStorage.getItem(key)==='1'}catch{return false}
}
function videoCard(i){
  const video=lessonSource(i)
  const title=videoTitle(i)
  const featured=week===1&&i===0
  const unavailable=resourceLabel(1+i*2)
  const watched=video&&!unavailable&&hasWatched(i)
  const action=unavailable||(!video
    ?activityStatus(featured?'Participants only':'Coming soon')
    :watched?button('<span aria-hidden="true">↻</span> Watch again','watch:'+i,'activity-action rewatch',`aria-label="Watch again — ${title}"`)
    :activityAction('video',title,'watch:'+i,/\.mp4(?:$|[?#])/i.test(video)?null:video))
  return `<div class="day video-day"><article class="${featured?'featured-video':''}">
    <div><div class="activity-kind">${lessons[week-1].videoTitles?.[i]?'Video '+(i+1):''}${video&&!unavailable&&!watched?'<span class="new-video">New</span>':''}</div><h3>${title}</h3>${videoDescription(i)}</div>
    ${action}</article></div>`
}
const reflectionPositions=new Map()
function reflectionIndex(key,messages){
  let next=reflectionPositions.get(key)
  try{
    const saved=localStorage.getItem(key+':next')
    if(saved!==null&&messages[Number(saved)])next=Number(saved)
  }catch{}
  return next
}
const stars=`<svg class="stars" viewBox="0 0 100 160" aria-hidden="true" fill="none" stroke="currentColor">
  <ellipse cx="83" cy="69" rx="56" ry="99" transform="rotate(19 83 69)" stroke-width=".65"/>
  <path d="M53 3Q53 28 35 28Q53 28 53 53Q53 28 71 28Q53 28 53 3Z"/>
  <path fill="currentColor" d="M27 88Q27 108 13 108Q27 108 27 128Q27 108 41 108Q27 108 27 88ZM54 124Q54 136 45 136Q54 136 54 148Q54 136 63 136Q54 136 54 124Z"/>
</svg>`
// Reuse the same media element to avoid a second authenticated range request.
let warmLesson,lessonObserver
function prepareLesson(){
  lessonObserver?.disconnect()
  const watchButton=app.querySelector('[data-action="watch:0"]')
  const network=navigator.connection
  if(!online||videoSlot(0)?.linked||week!==1||!watchButton||network?.saveData||/2g/.test(network?.effectiveType)||!window.IntersectionObserver)return
  lessonObserver=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting)||!watchButton.isConnected)return
    lessonObserver.disconnect()
    const video=document.createElement('video')
    video.preload='metadata'
    video.playsInline=true
    video.src=lessonSource(0)+'#t=0.1'
    warmLesson=video
    setTimeout(()=>{
      if(warmLesson!==video)return
      warmLesson=null
      video.removeAttribute('src')
      video.load()
    },45000)
  })
  lessonObserver.observe(watchButton)
}
function watch(i){
  const src=lessonSource(i)
  if(!src)return
  const key=videoKey(i)
  const link=videoSlot(i)?.link
  const first=!link&&week===1&&i===0
  const messages=lessons[week-1].affirmations?.[i]??[
    'I can take one small idea from this lesson and try it today.',
    'I can practise at my own pace.',
    'I can build a new habit one small step at a time.'
  ]
  show(`<section class="panel lesson"><div class="eyebrow">Week ${week} · Video ${i+1}</div><h1>${videoTitle(i)}</h1>
    <div class="lesson-preview">
      ${videoDescription(i)}
      <video controls controlslist="nodownload" playsinline preload="metadata" aria-label="${videoTitle(i)}"></video>
    </div>
    <div class="reflection" hidden><div class="save-result" role="status"></div>
      <div class="aurora">${stars}<div class="eyebrow">A thought to keep</div>
      <blockquote aria-live="polite"></blockquote></div>
      <button type="button" class="replay">↻ Watch again</button>
    </div>
    <p role="status"></p>${button('Back to week','exit')}</section>`)
  let video=app.querySelector('video')
  if(first&&warmLesson&&!warmLesson.error){
    video.replaceWith(warmLesson)
    video=warmLesson
    warmLesson=null
    video.controls=true
    video.setAttribute('aria-label',videoSlot(i)?.title||videoTitle(i))
  }
  video.setAttribute('controlslist','nodownload')
  video.oncontextmenu=event=>event.preventDefault()
  const reflection=app.querySelector('.reflection')
  const status=app.querySelector('.lesson > p[role=status]')
  video.onerror=()=>{status.textContent='This lesson is unavailable. Please check with your organiser.'}
  function displayReflection(index){
    reflection.hidden=false
    reflection.querySelector('.aurora').dataset.tone=1+(index+i+week-1)%6
    reflection.querySelector('blockquote').textContent='“'+messages[index]+'”'
  }
  const next=reflectionIndex(key,messages)
  if(next!==undefined)displayReflection((next+messages.length-1)%messages.length)
  const lessonWeek=week
  const complete=()=>{
    if(online)saveCompletion(lessonWeek,1+i*2,reflection.querySelector('.save-result'))
    const index=reflectionIndex(key,messages)??0
    const following=(index+1)%messages.length
    reflectionPositions.set(key,following)
    watchedVideos.add(key)
    try{
      localStorage.setItem(key,'1')
      localStorage.setItem(key+':next',String(following))
    }catch{}
    displayReflection(index)
    reflection.scrollIntoView({block:'nearest'})
  }
  if(link){
    const frame=document.createElement('iframe')
    frame.title=videoSlot(i).title
    frame.src=link
    frame.allowFullscreen=true
    const mark=document.createElement('button')
    mark.textContent='Mark as watched'
    mark.className='primary'
    mark.onclick=complete
    frame.allow='autoplay; fullscreen; encrypted-media; picture-in-picture'
    frame.referrerPolicy='strict-origin-when-cross-origin'
    const reload=document.createElement('button')
    reload.type='button'
    reload.textContent='Reload video'
    reload.onclick=()=>{
      status.textContent='If the player stays blank, ask your organiser to check Drive sharing and video processing.'
      frame.src=link
    }
    const controls=document.createElement('div')
    controls.className='actions'
    controls.append(mark,reload)
    video.replaceWith(frame,controls)
    reflection.querySelector('.replay').onclick=()=>{
      frame.src=link
      frame.scrollIntoView({block:'center'})
    }
    return
  }
  video.onended=complete
  reflection.querySelector('.replay').onclick=()=>{
    video.currentTime=0
    video.focus()
    video.play().catch(()=>{status.textContent='Press play to watch again.'})
  }
  video.onplaying=()=>{status.textContent=''}
  // Display an opening frame without autoplay or a publicly hosted thumbnail.
  video.preload='auto'
  if(!video.src)video.src=src+'#t=0.1'
  if(video.readyState<2){
    status.textContent='Loading video…'
    video.onloadeddata=()=>{status.textContent=''}
  }

}
async function saveCompletion(week,day,box){
  box.textContent=day===5?'Saving…':''
  try{
    await api('completeResource',{week,day})
    if(day===5)box.textContent='✓ Worksheet completed'
  }catch{
    box.textContent='Progress could not be saved. '
    const retry=document.createElement('button')
    retry.textContent='Retry'
    retry.onclick=()=>saveCompletion(week,day,box)
    box.append(retry)
  }
}
function worksheet(){
  if(online)return request('Opening worksheet…',()=>api('worksheet',{week}),data=>showWorksheet(data.tasks))
  showWorksheet(lessons[week-1].tasks)
}
function showWorksheet(tasks){
  const lesson=lessons[week-1]
  show(`<section class="panel sheet"><div class="eyebrow">Week ${week} · Worksheet</div>
    <h1>${lesson.title}</h1><p>Use paper and a pencil. Take your time.</p>
    ${tasks.map((task,i)=>`<div class="exercise"><strong>${i+1}. ${task}</strong></div>`).join('')}
    ${online?'<div class="save-result" role="status">'+primary('Mark complete','finishSheet')+'</div>':''}
    <div class="actions">${button('Back to week','exit')}${primary('Print or save PDF','printSheet')}</div></section>`)
}
function home(){
  practice=false
  retryAction=null
  confetti.replaceChildren()
  playing=false
  game=null
  const start=(week-1)*2
  const lesson=lessons[week-1]
  show(`<section class="hero aurora" data-tone="${week}">${stars}<div class="eyebrow">Week ${week} of 6</div>
  <h1>${lesson.theme}</h1>
  <p>“${lesson.affirmation}”</p></section>
  <div class="overview"><div class="activities">
  <div class="section row"><h2>Weekly activities</h2></div>
  <div class="weeks" role="group" aria-label="Choose a week">${[1,2,3,4,5,6].map(n=>button('Week '+n,'week:'+n,'','aria-pressed="'+(week===n)+'"')).join('')}</div>
  <section aria-label="Week ${week}" class="library programme">
    ${lesson.videos.map((video,i)=>`
      ${videoCard(i)}
      <div class="day game-day">${card(games[start+i],start+i)}</div>`).join('')}
    <div class="day worksheet-day"><h3>Worksheet</h3>${resourceLabel(5)||button('Open worksheet','worksheet')}</div>
  </section>
  </div>
  <aside class="board" tabindex="-1" aria-label="Leaderboard">
    <h2>Leaderboard</h2>
    <div class="period" role="group" aria-label="Leaderboard period">
      ${button('Weekly','period:1','','aria-pressed="'+weekly+'"')}
      ${button('All Time','period:0','','aria-pressed="'+!weekly+'"')}
    </div>
    <div class="board-body" aria-live="polite">Loading standings…</div>
  </aside></div>
  ${online?`<div class="actions"><strong>${player}</strong>${profile.needsPassword?button('Set password','setup'):''}${button('Sign out','signout')}</div><p class="privacy">The leaderboard shows your name, score and time to other players.</p>`:''}`)
  prepareLesson()
  leaderboard()
}
function intro(i){
  if(online&&!profile.available.includes(games[i].id))return home()
  practice=records[games[i].id]==='Completed'
  game=games[i]
  if(online&&game.id==='memory-flip'){
    for(const item of objects){
      const photo=new Image()
      photo.src=picturePath(item)
    }
  }
  const options=modes(game)
  const choiceLabel=options===levels?'Difficulty':game.id==='mystery-room'?'Room':'Play mode'
  show(`<section class="panel intro">
    ${button('← Activities','exit','back-link')}
    <h1>${game.title}</h1>
    <div class="directions"><strong>How to play</strong><p>${game.instructions}</p>${benefitNote()}</div>
    <label for="player-name">Name (required)</label>
    <input id="player-name" required maxlength="30" autocomplete="off" aria-describedby="name-error" placeholder="Your name" value="${player}">
    <div id="name-error" role="alert"></div>
    <fieldset><legend>${choiceLabel}</legend>
      <div class="mode-list">${options.map((option,n)=>`
        <label><input type="radio" name="level" value="${n}" ${n===0?'checked':''}><span>${option}</span></label>`).join('')}
      </div>
    </fieldset>
    <p class="small">${practice?'Practice only.':'Only your first completed game counts towards the leaderboard. You can practise afterwards.'}</p>
    ${primary(practice?'Start practice':'Start game','start')}
  </section>`)
  const field=app.querySelector('#player-name')
  field.readOnly=online
  field.oninput=()=>{
    field.removeAttribute('aria-invalid')
    app.querySelector('#name-error').textContent=''
  }
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)start()}
}
function start(restart=false){
  if(online&&restart)return home()
  clearTimeout(timer)
  if(!restart)level=Number(app.querySelector('input[name=level]:checked').value)
  if(!restart){
    const field=app.querySelector('#player-name')
    const name=safeName(field.value)
    if(!name){
      field.setAttribute('aria-invalid','true')
      app.querySelector('#name-error').textContent='Enter a name with at least one letter to start.'
      field.focus()
      return
    }
    player=name
    if(!online){
      try{localStorage.setItem(nameKey,player)}catch{}
      loadProgress()
      practice=records[game.id]==='Completed'
    }
  }
  if(practice){
    active=seed=sceneIndex=undefined
    moves=[]
    if(!online)return launch(restart)
    return request('Opening practice…',()=>api('me'),next=>{
      if(next.name!==profile.name)return location.reload()
      Object.assign(profile,next)
      records=next.records
      if(!next.available.includes(game.id)||records[game.id]!=='Completed')return home()
      launch(false)
    })
  }
  if(online){
    const payload={id:crypto.randomUUID(),game:game.id,level}
    playing=false
    return request('Starting activity…',()=>api('start',payload),data=>{
      active=data.id
      moves=[]
      seed=data.seed
      sceneIndex=undefined
      launch(restart)
    })
  }
  launch(restart)
}
function launch(restart){
  const offset=seed===undefined?0:seed%objects.length
  picturePool=seed===undefined?objects:objects.concat(objects).slice(offset,offset+12)
  beginRun()
  playing=true
  if(!practice)track(restart?'game_restarted':'game_started')
  round=1
  if(game.id==='find-the-connection')questionSet=shuffle(connections[level]).slice(0,3)
  total=game.id==='spot-the-difference'?3+level:game.id==='memory-flip'?4+level*2:game.id==='colour-confusion'?6:3
  if(game.id==='pattern-detective')questionSet=shuffle(sequences[level]).slice(0,3)
  if(game.id==='word-shuffle')questionSet=shuffle(wordBank[level]).slice(0,3)
  if(game.id==='picture-swap')questionSet=shuffle(picturePool).slice(0,3)
  if(game.id==='mystery-room'){digits=[];total=4}
  prepareVariation()
  newRound()
}
function newRound(){
  state={}
  engines[game.id]()
}
function frame(content,keepPosition=false,label='',done=0){
  const flip=game.id==='memory-flip'
  const spotGame=game.id==='spot-the-difference'
  const value=label?done:flip?state.pairs:round-1
  show(`<section class="panel"><div class="row">${button('← Exit','exit')}${practice?'<b>Practice</b>':online||attempt?'':button('Restart','restart')}</div>
  <h1>${game.title}</h1><b>${label?label+' '+done:spotGame?'Differences found 0':flip?'Pairs found '+value:'Round '+round} of ${total}</b>${bar(value,total)}
  ${content}<p role="status" id="feedback"></p></section>`,keepPosition)
}
function feedback(msg){document.querySelector('#feedback').textContent=msg}
function finish(){
  if(practice){
    playing=false
    if(dialog.open)dialog.close()
    celebrate()
    return show(`<section class="panel"><div class="eyebrow">Practice complete</div><h1>Well done!</h1>
      <div class="actions">${primary('Return to activities','exit')}${button('Play again','practice:'+games.indexOf(game))}</div></section>`)
  }
  if(attempt){verified=score100(game.id,level,rewards.points);return}
  if(online){
    playing=false
    if(dialog.open)dialog.close()
    const payload={id:active,moves,game:game.id,level}
    try{sessionStorage.setItem('remind-pending',JSON.stringify(payload))}catch{}
    return submit(payload)
  }
  confirmFinish()
}
function submit(payload){
  request('Saving your result…',()=>api('finish',payload),data=>{
    try{sessionStorage.removeItem('remind-pending')}catch{}
    confirmFinish(data)
  })
}
function confirmFinish(data){
  if(dialog.open)dialog.close()
  playing=false
  celebrate()
  const summary=online?`<p class="summary">${player}, you earned ${data.points} points!</p>`:saveRun()
  boardUpdated=0
  boardRequest=null
  track('game_completed')
  show(`<section class="panel"><div class="eyebrow">${online?'Result saved':'Demo activity completed'}</div><h1>Wonderful work!</h1>
  <p>You took a little time for your mind today.</p><b>${game.title} · ${total} ${game.id==='mystery-room'?'clues collected':game.id==='memory-flip'?'pairs found':game.id==='spot-the-difference'?'differences found':'rounds played'}</b>
  ${summary}<div class="actions">${primary('Return to activities','exit')}</div></section>`)
}
// Remember only item indices. Scored games and the server verifier always
// keep the original seeded draw. Practice favours items outside the last set.
const previousDraws=new Map()
function varied(pool,draw){
  if(attempt)return draw
  if(pool===objects){
    // Keep a shuffled queue across rounds and difficulty changes. Practice
    // cycles through the entire gallery before reusing a picture.
    const key=profileKey()+':gallery:'+game.id
    let queue=previousDraws.get(key)
    if(!queue)try{queue=JSON.parse(localStorage.getItem(key))}catch{}
    if(!Array.isArray(queue))queue=[]
    const remaining=[...new Set(queue.filter(item=>objects.includes(item)))]
    const unseen=objects.filter(item=>!remaining.includes(item))
    const all=remaining.concat(practice?shuffle(unseen):unseen)
    const selected=practice?all.slice(0,draw.length):draw
    const unused=all.filter(item=>!selected.includes(item))
    const rest=practice?unused.concat(shuffle(selected)):unused
    previousDraws.set(key,rest)
    try{localStorage.setItem(key,JSON.stringify(rest))}catch{}
    return selected
  }
  const key=profileKey()+':last-draw:'+game.id+':'+level+':'+round
  let selected=draw
  if(practice){
    let last=previousDraws.get(key)
    if(!last)try{last=JSON.parse(localStorage.getItem(key))}catch{}
    const used=new Set(Array.isArray(last)?last:[])
    const order=shuffle(pool)
    const fresh=order.filter(item=>!used.has(pool.indexOf(item)))
    const repeats=order.filter(item=>used.has(pool.indexOf(item)))
    selected=fresh.concat(repeats).slice(0,draw.length)
  }
  const indices=selected.map(item=>pool.indexOf(item))
  previousDraws.set(key,indices)
  try{localStorage.setItem(key,JSON.stringify(indices))}catch{}
  return selected
}
let roomPuzzles
function prepareVariation(){
  const pool={
    'find-the-connection':connections[level],
    'pattern-detective':sequences[level],
    'word-shuffle':wordBank[level],
    'picture-swap':objects
  }[game.id]
  if(pool)questionSet=varied(pool,questionSet)
  if(game.id==='mystery-room'){
    const count=varied([2,3,4,5,6],[level?3:4])[0]
    roomPuzzles=practice?practicePuzzles(count):rooms[level][1]
  }
}
function practicePuzzles(count){
  const digits=['1','2','3','4','5','6','7','8','9']
  const alternatives=n=>shuffle(digits.filter(d=>d!==String(n))).slice(0,3)
  const [icon,other]=level?['star','moon']:['leaf','flower']
  const icons=shuffle([...Array(count).fill(icon),...Array(8-count).fill(other)])
  const number=pick([3,4,5,6,7,8,9])
  const word=['THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE'][number-3]
  const letters=shuffle(word)
  if(letters.join('')===word)letters.push(letters.shift())
  const step=level?-2:2
  const end=level?pick([1,2,3]):pick([7,8,9])
  const series=[3,2,1].map(n=>end-step*n).join(', ')
  const lock=pick([2,3,4,5,6,7,8])
  return [
    ['A painted window','How many '+(level?'stars':'leaves')+' can you see?',String(count),alternatives(count),'Count only the '+icon+' shapes.','There are '+count+' '+icon+' shapes.',icons.join(' ')],
    ['A folded note','Unscramble '+letters.join(' ')+'. Which number is it?',String(number),alternatives(number),'Start with '+word[0]+'.',word+' is the number '+number+'.'],
    ['A row of tiles','Which digit follows '+series+'?',String(end),alternatives(end),'Look at the gaps.',(level?'Subtract':'Add')+' two each time to reach '+end+'.'],
    ['The hidden key','Which digit lies between '+(lock-1)+' and '+(lock+1)+'?',String(lock),alternatives(lock),'Count forward one step from '+(lock-1)+'.',lock+' sits between the two numbers.']
  ]
}
function solved(){
  if(game.id!=='number-rush')recordSuccess(!state.retried)
  celebrate()
  stopClock()
  frame(`<h2>Well done!</h2><p>${state.explanation?state.explanation:state.answer?'That’s right. '+state.answer:game.id==='shopping-basket'?'Everything on your list is in the basket!':'You recreated the pattern.'}</p>
    <div class="actions">${primary(round===total?'Finish':'Next round','next')}</div>`)
}
const grid=(cols,html)=>`<div class="grid" style="--cols:${cols}">${html}</div>`
function flip(){
  const deck=varied(objects,shuffle(picturePool).slice(0,total))
  state={deck:shuffle([...deck,...deck]),pairs:0,open:[],matched:new Set()}
  drawCards()
}
function drawCards(keepPosition=false){
  frame(grid(4,state.deck.map((item,i)=>{
    const visible=state.matched.has(i)||state.open.includes(i)
    return button(visible?`<img alt="" src="${picturePath(item)}">`:'✧','flip:'+i,visible?'marked':'back',
      `aria-label="Card ${i+1} ${visible?item:'face down'}" ${visible?'disabled':''}`)
  }).join('')),keepPosition)
}
function reveal(i){
  const {open,deck,matched}=state
  if(open.includes(i)||matched.has(i))return
  if(open.length===2){
    clearTimeout(timer)
    open.length=0
  }
  open.push(i)
  if(open.length===1){drawCards(true);feedback(deck[i]);return}
  if(deck[open[0]]===deck[i]){
    open.forEach(n=>matched.add(n))
    state.open=[]
    recordSuccess(!state.retried)
    state.pairs++
    celebrate()
    drawCards(true)
    feedback('A pair! '+deck[i])
    if(state.pairs===total){stopClock();timer=waitForFlip(finish,350)}
  }else{
    state.retried=true
    drawCards(true)
    timer=waitForFlip(()=>{state.open=[];drawCards(true)},850)
  }
}
const collection=items=>grid(items.length===4?2:items.length>6?4:3,items.map(item=>{
  return `<div class="object"><img alt="" src="${picturePath(item)}">${item}</div>`
}).join(''))
function missing(){
  state.items=varied(objects,shuffle(picturePool).slice(0,3+level+round))
  state.answer=pick(state.items)
  frame('<p>Take a moment to remember these objects.</p>'+collection(state.items)+
    '<div class="actions">'+primary('Hide objects','hide')+'</div>')
}
function recall(){
  const remaining=state.items.filter(x=>x!==state.answer)
  const distractors=shuffle(picturePool.filter(x=>!state.items.includes(x))).slice(0,3)
  frame('<p>Which object disappeared?</p>'+collection(remaining)+choices([state.answer,...distractors]))
}
function choices(items){
  state.options=shuffle(items)
  return '<div class="actions">'+state.options.map((x,i)=>button(x,'answer:'+i)).join('')+'</div>'
}
function itemArt(item){
  return `<img src="${picturePath(item)}" alt="" class="item-art">`
}
function pattern(){
  const size=3+level
  const cells=Array.from({length:size**2},(_,i)=>i)
  state={size,cells,target:varied(cells,shuffle(cells).slice(0,2+round+level)),selected:new Set()}
  state.marker=varied(groceries,[groceries[(state.target[0]+round*5)%groceries.length]])[0]
  drawGrid(true)
}
function drawGrid(study,keepPosition=false){
  const {size,cells,target,selected}=state
  frame(`<p>${study?'Remember the marked squares.':'Choose '+target.length+' squares.'}</p>`+
    grid(size,cells.map(i=>{
      const on=study?target.includes(i):selected.has(i)
      return button(on?itemArt(state.marker):'','tile:'+i,on?'chosen':'',`aria-label="Row ${1+Math.floor(i/size)}, column ${1+i%size}" aria-pressed="${on}" ${study?'disabled':''}`)
    }).join(''))+'<div class="actions">'+(study?primary('Hide pattern','recall'):primary('Check pattern','check')+button('Look again','study'))+'</div>',keepPosition)
}
function colour(){
  const names=Object.keys(inks)
  const options=level?['1','2','3','4']:names
  const [word]=varied(options,[pick(options)])
  state.answer=pick(options.filter(x=>x!==word))
  const display=level?Array(Number(state.answer)).fill(['ONE','TWO','THREE','FOUR'][word-1]).join(' '):word.toUpperCase()
  frame(`<p>${level?'How many words are shown?':'What colour is the ink?'}</p>
    <div class="word" style="color:${level?'inherit':inks[state.answer]}">${display}</div>`+choices(options))
}
function basket(){
  const options=shuffle(groceries).slice(0,5+round+level*2)
  const target=varied(groceries,shuffle(options).slice(0,2+level+round))
  const choices=practice?shuffle([...target,...options.filter(x=>!target.includes(x)).slice(0,options.length-target.length)]):options
  state={options:choices,target,selected:new Set()}
  studyList()
}
function studyList(){
  state.selected.clear()
  frame(`<p>Remember these ${state.target.length} groceries.</p>
    <ul class="shopping">${state.target.map(item=>`<li>${itemArt(item)}${item}</li>`).join('')}</ul>
    <div class="actions">${primary('Hide list and shop','shop')}</div>`)
}
function shop(){
  frame(`<p>What was on your list?</p>
    <div class="shopping">${state.options.map((item,i)=>button(itemArt(item)+item,'grocery:'+i,'','aria-pressed="false"')).join('')}</div>
    <div class="actions">${primary('Check basket','verify')}${button('Review list','review')}</div>`)
  updateBasket()
}
function updateBasket(){
  const count=state.selected.size
  app.querySelector('[data-action="verify"]').disabled=count!==state.target.length
  feedback(`${count} of ${state.target.length} groceries selected`)
}
function grocery(i){
  const item=state.options[i]
  const selected=state.selected
  if(selected.has(item))selected.delete(item)
  else if(selected.size===state.target.length)return feedback('Tap an item to put it back.')
  else selected.add(item)
  app.querySelector(`[data-action="grocery:${i}"]`).setAttribute('aria-pressed',selected.has(item))
  updateBasket()
}
function verifyBasket(){
  const hits=state.target.filter(item=>state.selected.has(item)).length
  if(hits===state.target.length)solved()
  else tryAgain(`${hits} of ${state.target.length} belong in your basket. Try a swap!`)
}
function tea(c){
  return `<rect width="360" height="180" fill="#f4e2d5"/>
  <path fill="#c58b69" d="M0 132H360V180H0z"/><path fill="#a86a50" d="M0 158H360V180H0z"/>
  <circle cx="49" cy="41" r="25" fill="#fff9dd" stroke="#98575a" stroke-width="5"/>
  <path stroke="#57384b" stroke-width="4" stroke-linecap="round" d="M49 22V41h${c(0)?-14:14}"/>
  <rect x="111" y="11" width="56" height="61" fill="#fff9eb" stroke="#8b6346" stroke-width="5"/>
  ${c(1)?'<path fill="#c36750" d="M139 19l20 22-20 22-20-22z"/>':'<circle fill="#c36750" cx="139" cy="41" r="19"/>'}
  <path fill="#aed5cd" d="M196 6h70v75h-70z"/><path fill="#7da38d" d="M196 44q40 1 70 30v7h-70z"/>
  <path stroke="#fffaf4" stroke-width="6" fill="none" d="M196 6h70v75h-70zM231 6V81${c(2)?'':'M196 42h70'}M187 82h88"/>
  <path stroke="#624050" stroke-width="3" d="M316 0V24"/><path fill="#db9654" d="M302 23h28l14 36h-56z"/>
  <path fill="#ffedaf" d="M305 59a11 11 0 0 0 22 0"/>${c(3)?'<path stroke="#884043" stroke-width="7" d="M296 44h40"/>':''}
  <path fill="#336657" d="M61 128Q22 125 20 95Q55 96 61 128Q67 88 99 91Q96 119 61 128Q43 104 60 78Q78 103 61 128"/>
  ${c(4)?'<path fill="#a72c53" d="M60 112Q32 85 50 86L60 95L72 85Q88 94 60 112"/>':''}
  <path fill="#bc5c43" d="M36 121h50l-6 31H42z"/><path stroke="#fcd198" stroke-width="5" d="M38 130h46"/>
  <ellipse cx="176" cy="151" rx="42" ry="6" fill="#854f46"/>
  <circle cx="${c(5)?151:201}" cy="132" r="12" stroke="#fff7dc" stroke-width="6" fill="none"/>
  <path fill="#fff7dc" d="M150 118h52q0 33-26 33t-26-33"/><ellipse cx="176" cy="118" rx="26" ry="6" fill="#7e4a3e" stroke="#fff7dc" stroke-width="3"/>
  <path fill="#3a6a64" d="M244 137h86v14h-86z"/><path fill="#7d3850" d="M252 121h83v14h-83z"/>
  ${c(6)?'<path fill="#de9343" d="M242 105h79v14h-79z"/>':''}`
}
function shore(c){
  const cloud='<path fill="#fff9ef" d="M-23 7a10 10 0 0 1 12-13a13 13 0 0 1 24 2a9 9 0 0 1 11 11Z"/>'
  return `<rect width="360" height="180" fill="#b9dfe1"/>
  <path fill="#458e9b" d="M0 85h360v95H0z"/><path fill="#f7d49e" stroke="#fff5dc" stroke-width="6" d="M-5 104Q85 92 172 118T365 126V190H-5Z"/>
  <path fill="none" stroke="#71647b" d="M48 61q-25 2-21 17T8 92"/><path fill="#b34a68" d="M47 8l24 22-23 33-24-33z"/>
  ${c(0)?'<circle cx="48" cy="31" r="10" fill="#ffe7a6"/>':''}
  <g transform="translate(142 25)">${cloud}</g>${c(1)?`<g transform="translate(165 53)">${cloud}</g>`:''}
  <circle cx="240" cy="39" r="18" fill="#ee973b"/>${c(2)?'<circle stroke="#ee973b" stroke-dasharray="5 9" cx="240" cy="39" r="27" stroke-width="9" fill="none"/>':''}
  <path fill="#587467" d="M265 98q45-31 95-16v16z"/>
  <path fill="#fff9e9" d="M309 42h24l7 46h-38z"/><path fill="#be5340" d="M302 43l19-20 19 20zM307 56h28l2 13h-32z"/>
  <path fill="#403851" d="M316 76h10v12h-10z"/>
  ${c(3)?'<path fill="#853653" d="M320 26V5h24l-20 12v9z"/>':''}
  <path stroke="#965143" stroke-width="5" d="M60 110v45"/>
  <path fill="#db6450" d="M12 116a49 37 0 0 1 96 0Z"/>
  ${c(4)?'<path fill="#fff7dd" d="M36 116Q41 81 60 86Q81 85 84 116Z"/>':''}
  <circle cx="166" cy="145" r="23" fill="#fff3c6"/><path fill="#ba4262" d="M143 145a23 23 0 0 1 46 0q-23-18-46 0"/>
  ${c(5)?'<path fill="#458e9b" d="M143 145a23 23 0 0 0 46 0q-23 18-46 0"/>':''}
  ${c(6)?'<path d="M268 143l11-34" stroke="#75364a" stroke-width="6"/><circle cx="280" cy="107" r="8" fill="#75364a"/>':''}
  <path fill="#287e79" d="M245 131h47l-6 32h-35z"/><path stroke="#fff0c7" stroke-width="4" d="M250 144h38"/>`
}
function city(c){
  const star='<path fill="#ffdb89" d="M0-12L4-4L13 0L4 4L0 12L-4 4L-13 0L-4-4Z"/>'
  return `<rect width="360" height="180" fill="#343352"/>
  <circle cx="40" cy="37" r="22" fill="#ffe6aa"/>${c(0)?'<circle cx="51" cy="31" r="19" fill="#343352"/>':''}
  <g transform="translate(109 22)">${star}</g><g transform="translate(133 46)">${star}</g>
  ${c(1)?`<g transform="translate(157 19)">${star}</g>`:''}
  <path fill="#675677" d="M0 67h106v31h70V75h86v24h98v75H0z"/>
  <path stroke="#e9b0a0" stroke-width="4" d="M207 66V21${c(2)?'M229 66V33':''}"/>
  <path fill="#287076" d="M190 61h56v95h-56z"/><path stroke="#ffe1a0" stroke-width="9" stroke-dasharray="11 7" d="M206 72v70M228 72v70"/>
  <path fill="#a65062" d="M273 84h87v69h-87z"/><path fill="#d88b73" d="M15 80h85v76H15z"/>
  <circle cx="310" cy="55" r="23" fill="#722e53" stroke="#e89b87" stroke-width="4"/>
  ${c(3)?'<circle cx="310" cy="55" r="12" fill="#ffdb89"/>':`<g transform="translate(310 55) scale(1.3)">${star}</g>`}
  <path fill="#fff1bc" d="M29 92h24v40H29zM65 92h24v40H65zM125 119h54v37h-54z"/>
  <path stroke="#523254" stroke-width="5" d="M18 134h80M18 146h80"/>
  ${c(4)?'<path fill="#195951" d="M59 117Q36 112 35 93Q56 94 59 117Q69 88 84 93Q81 114 59 117"/><path fill="#a44347" d="M46 114h26l-4 20H50z"/>':''}
  <path fill="#cc5371" d="M122 100h60l9 23h-78z"/>
  ${c(5)?'<path fill="#ffeab2" d="M132 100h12l-2 23h-14zM160 100h12l4 23h-14z"/>':''}
  <path fill="#32283e" d="M0 155h360v25H0z"/>
  ${c(6)?'':'<rect x="266" y="112" width="22" height="12" rx="3" fill="#fff5cd"/>'}
  <path fill="#f7af42" d="M230 145l19-5 11-19h37l13 19 16 5v14h-96z"/>
  <path fill="#463551" d="M255 139l8-14h30l10 14z"/>
  <circle cx="250" cy="158" r="10" fill="#191f35"/><circle cx="307" cy="158" r="10" fill="#191f35"/>`
}

function lakeside(changed){
  return `    <rect width="360" height="180" fill="#fce1ce"/>
    <circle cx="50" cy="34" r="22" fill="#ed9855"/>
    ${changed(0)?'<circle cx="61" cy="27" r="19" fill="#fce1ce"/>':''}
    <path stroke="#69364a" stroke-width="3" fill="none" d="M119 26q6-1 10 5q3-7 10-8M148 40q6-2 10 4q3-7 10-8${changed(1)?'M153 19q6-1 10 4q3-7 10-8':''}"/>
    ${changed(2)?'':'<path fill="#fffaf3" d="M222 40a11 11 0 0 1 14-16a16 16 0 0 1 31 2a9 9 0 0 1 13 14Z"/>'}
    <path fill="#cb9491" d="M0 100L99 44L170 95L220 51L264 83L317 47L360 82V130H0Z"/>
    <path fill="#885970" d="M0 79Q78 125 159 67L247 111Q304 68 360 92V123H0Z"/>
    <path fill="#8dbdb6" d="M0 111H360V180H0Z"/>
    <path stroke="#f8e7c8" stroke-width="3" d="M112 123h35m61 14h42m-126 24h72m-141-13h39"/>
    <path fill="#437562" d="M0 93Q50 90 127 129H0M360 100L240 120H360M360 139Q289 140 206 180H360"/>
    <path stroke="#6d4035" stroke-width="6" d="M325 115V78"/>
    ${changed(3)?'<path fill="#275847" d="M300 98L325 52L349 98Z"/>':'<circle fill="#275847" cx="325" cy="79" r="23"/>'}
    <path fill="#ffe9bd" d="M40 125V95H100V125Z"/>
    <path fill="#a14744" d="M32 96L70 70L108 96Z"/>
    <path fill="#633a40" d="M64 125v-21h12v21M47 103h10v10H47Z${changed(4)?'M83 103h10v10H83Z':''}"/>
    <path fill="#653b50" d="M157 143h56l-10 10h-36Z"/>
    <path stroke="#653b50" stroke-width="2" d="M185 144V102"/>
    <path fill="#fffcdf" d="M182 107L161 139H182Z"/>
    ${changed(5)?'<path fill="#ba4c46" d="M189 115L208 139H189Z"/>':''}
    ${[262,289,276].slice(0,changed(6)?3:2).map((x,i)=>`<path stroke="#244f43" stroke-width="3" d="M${x} 180v-36"/><rect x="${x-4}" y="${132+i*4}" width="8" height="19" rx="4" fill="#743a2e"/>`).join('')}
`
}
const artwork=[lakeside,tea,shore,city]
const sceneKey='remind-scene-rotation'
let sceneIndex
try{
  const saved=Number.parseInt(localStorage.getItem(sceneKey),10)
  if(!attempt&&!online&&artwork[saved])sceneIndex=saved
}catch{}
function scene(second){
  const changed=i=>second&&state.changes.includes(i)
  const landmarks=state.details
  return `<div class="lake" role="group" aria-label="Scene ${second?2:1}">
  <svg viewBox="0 0 360 180" aria-hidden="true">
    ${artwork[sceneIndex](changed)}
  </svg>
  ${landmarks.map(([name,x,y],i)=>button('','spot:'+i,'hot',`aria-label="${name}, ${landmarks[i][changed(i)?5:4]}" style="left:${x/3.6}%;top:${y/1.8}%"`)).join('')}
  </div>`
}
function differences(){
  sceneIndex=sceneIndex===undefined?pick(artwork.map((_,i)=>i)):(sceneIndex+1)%artwork.length
  sceneIndex=varied(artwork.map((_,i)=>i),[sceneIndex])[0]
  if(!attempt&&!online)try{localStorage.setItem(sceneKey,String(sceneIndex))}catch{}
  const [title,landmarks]=sceneDetails[sceneIndex]
  state={details:landmarks,hinted:new Set(),changes:shuffle(landmarks.map((_,i)=>i)).slice(0,total),found:new Set()}
  frame(`<div class="scene-title">${title}</div><div class="scenes">${scene(false)}${scene(true)}</div>
    <div class="actions">${button('Show hint','hint')}</div>
    <div class="alternatives">${landmarks.map(([name],i)=>button(name,'spot:'+i)).join('')}</div>`)
}
function spot(i){
  if(state.found.has(i))return
  if(!state.changes.includes(i)){
    state.retried=true
    return
  }
  recordSuccess(!state.retried&&!state.hinted.has(i))
  state.found.add(i)
  app.querySelectorAll(`[data-action="spot:${i}"]`).forEach(el=>{
    el.disabled=true
    el.classList.add('found')
    el.textContent='✓ '+el.textContent
  })
  app.querySelector('progress').value=state.found.size
  app.querySelector('.panel b').textContent=`Differences found ${state.found.size} of ${total}`
  feedback(state.details[i][0]+' spotted!')
  if(state.found.size===total){
    stopClock()
    const hintButton=app.querySelector('[data-action="hint"]')
    hintButton.dataset.action='next'
    hintButton.textContent='Finish'
    hintButton.classList.add('primary')
    round=total
  }
  celebrate()
}
let questionSet
function connection(){
  const [clues,answer,others,hint,explanation]=questionSet[round-1]
  state={answer,hint,explanation}
  frame(`<p>What connects these three clues?</p>
    <ul class="clues">${clues.map(word=>`<li>${word}</li>`).join('')}</ul>
    <div class="connections">${choices([answer,...others])}</div>
    <div class="actions">${button('Show hint','clue')}</div>`)
}
// Pattern Detective
function detective(){
  const [series,answer,others,hint,explanation]=questionSet[round-1]
  state={answer,hint,explanation}
  frame(`<p>What comes next?</p>
    <div class="series">${series.split(' ').map(x=>`<span>${x}</span>`).join('')}<span>?</span></div>
    <div class="connections">${choices([answer,...others])}</div>
    <div class="actions">${button('Show hint','clue')}</div>`)
}

// Word Shuffle
function wordShuffle(){
  const [word,clue]=questionSet[round-1]
  const letters=shuffle(word)
  if(letters.join('')===word)letters.push(letters.shift())
  state={word,letters,chosen:[],explanation:word+' fits the clue!'}
  frame(`<p>${clue}</p>
    <div class="answer-line" aria-live="polite"></div>
    <div class="letters" style="--cols:${letters.length<=4?4:Math.ceil(letters.length/2)}">${letters.map((l,i)=>button(l,'letter:'+i)).join('')}</div>
    <div class="actions">${button('Undo','erase')}${button('Hint','wordHint')}${primary('Check','wordCheck')}</div>`)
  updateWord()
}
function updateWord(){
  const {chosen,letters}=state
  app.querySelector('.answer-line').textContent=letters.map((_,i)=>letters[chosen[i]]||'·').join('')
  app.querySelectorAll('.letters button').forEach((el,i)=>el.disabled=chosen.includes(i))
  app.querySelector('[data-action="erase"]').disabled=!chosen.length
  app.querySelector('[data-action="wordCheck"]').disabled=chosen.length!==letters.length
  feedback('')
}
function wordHint(){
  const {word,letters,chosen}=state
  let n=0
  while(n<word.length&&letters[chosen[n]]===word[n])n++
  if(n===word.length)return feedback('Ready to check your word.')
  state.retried=true
  chosen.length=n
  chosen.push(letters.findIndex((l,i)=>l===word[n]&&!chosen.includes(i)))
  updateWord()
  feedback('Keep going from here.')
}
function wordCheck(){
  if(state.chosen.map(i=>state.letters[i]).join('')===state.word)return solved()
  state.chosen=[]
  updateWord()
  tryAgain('Try a new order, or tap Hint for the next letter.')
}

// Picture Swap
function pictureSwap(){
  const size=level+2
  const item=questionSet[round-1]
  const tiles=shuffle(Array.from({length:size*size},(_,i)=>i))
  if(tiles.every((v,i)=>v===i))tiles.reverse()
  state={tiles,size,item,selected:-1,moves:0,explanation:'You put the picture back together.'}
  frame(`<div class="model"><img src="${picturePath(item)}" alt="Original picture of a ${item}"><span>Tap two pieces to swap them.</span></div>
    <div class="mosaic" style="--size:${size}">${tiles.map((_,i)=>button('','piece:'+i)).join('')}</div>
    <div class="actions">${button('Show a move','pictureHint')}</div>`)
  paintPicture()
}
function paintPicture(){
  const {tiles,size,selected,item}=state
  const correct=tiles.filter((v,i)=>v===i).length
  if(correct===tiles.length){
    const image=app.querySelector('.model img').cloneNode()
    solved()
    image.className='restored'
    app.querySelector('.actions').before(image)
    return
  }
  app.querySelectorAll('.mosaic button').forEach((el,i)=>{
    const id=tiles[i]
    el.classList.toggle('suggest',state.suggestion?.includes(i)??false)
    el.setAttribute('aria-pressed',i===selected)
    el.setAttribute('aria-label',`Position ${i+1}, piece ${id+1}`)
    el.innerHTML=`<img draggable="false" alt="" src="${picturePath(item)}" style="left:-${id%size*100}%;top:-${Math.floor(id/size)*100}%">`
  })
  feedback(`${correct} of ${tiles.length} in place · ${state.moves} swaps`)
}
function piece(i){
  const {tiles,selected}=state
  if(selected>=0&&selected!==i){
    const temp=tiles[i]
    tiles[i]=tiles[selected]
    tiles[selected]=temp
    if(tiles[i]!==i&&tiles[selected]!==selected)state.retried=true
    state.moves++
    state.suggestion=[]
  }
  state.selected=selected===-1?i:-1
  paintPicture()
}
function pictureHint(){
  state.retried=true
  const i=state.tiles.findIndex((v,j)=>v!==j)
  state.selected=-1
  const j=state.tiles.indexOf(i)
  state.suggestion=[i,j]
  paintPicture()
  feedback(`Swap pieces in positions ${i+1} and ${j+1}.`)
}

// Number Rush uses a fresh board each round. Time is only a tie-breaker.
function numberRush(){
  rewards.previous=false
  const size=3+level
  const [offset]=varied([0,1,2,3,4,5,6],[0])
  const sequence=Array.from({length:size*size},(_,i)=>(offset+(round===2?size*size-i:i+1))*(round===3?2:1))
  const title=['Count up','Count down','Even numbers'][round-1]
  state={sequence,index:0,chain:0,best:0}
  frame(`<div class="rush-head"><span>${title}</span><strong role="status" id="target">Tap ${sequence[0]}</strong></div>
    <div class="rush" style="--size:${size}">${shuffle(sequence).map(n=>button(n,'number:'+n)).join('')}</div>
    <div class="rush-info"><span id="chain">0 of ${sequence.length}</span>${button('Show next','rushHint')}</div>`)
}
function rushHint(){
  state.retried=true
  state.chain=0
  const n=state.sequence[state.index]
  app.querySelector(`[data-action="number:${n}"]`).classList.add('suggest')
  feedback('Look for the outlined tile.')
}
function number(n){
  const {sequence,index}=state
  if(n!==sequence[index]){
    state.chain=0
    tryAgain('Look for '+sequence[index]+' next.')
    return
  }
  const tile=app.querySelector(`[data-action="number:${n}"]`)
  tile.classList.remove('suggest')
  tile.disabled=true
  tile.textContent='✓'
  tile.setAttribute('aria-label',n+' found')
  state.index++
  state.chain++
  recordSuccess(!state.retried)
  state.best=Math.max(state.best,state.chain)
  if(state.index===sequence.length){
    state.explanation=`You found all ${sequence.length} numbers. Your longest streak was ${state.best}!`
    solved()
    return
  }
  app.querySelector('#target').textContent='Tap '+sequence[state.index]
  app.querySelector('#chain').textContent=state.index+' of '+sequence.length
  feedback(state.chain>=3?state.chain+' in a row!':'')
}
// Mystery Room
let digits
function codeStrip(){
  return `<div class="series code" aria-label="Clues collected">${[0,1,2,3].map(i=>`<span>${digits[i]??'·'}</span>`).join('')}</div>`
}
function room(){
  const [title]=rooms[level]
  const [name,prompt,answer,others,hint,explanation,icons]=roomPuzzles[round-1]
  state={answer,hint,explanation}
  const shapes={
    leaf:'<path fill="#306f59" d="M4 36Q0 7 35 4Q39 37 4 36"/><path stroke="#fff" d="M4 36L27 13"/>',
    flower:'<path fill="#ad4966" d="M20 10C10-8 0 12 10 20C-8 25 12 44 20 30C30 47 47 26 30 20C48 10 28-5 20 10"/><circle fill="#ffdb80" cx="20" cy="20" r="6"/>',
    moon:'<path fill="#77486b" d="M27 3A18 18 0 1 0 37 27A17 17 0 0 1 27 3"/>',
    star:'<path fill="#b56a14" d="M20 1L26 14L40 15L29 25L32 39L20 31L7 39L10 25L0 15L14 14Z"/>'
  }
  frame(`<div class="eyebrow">${title}</div>${codeStrip()}<h2>${name}</h2><p>${prompt}</p>
    ${icons?'<div class="glass">'+icons.split(' ').map(icon=>`<svg viewBox="0 0 40 40" role="img" aria-label="${icon}">${shapes[icon]}</svg>`).join('')+'</div>':''}
    <div class="connections">${choices([answer,...others])}</div>
    <div class="actions">${button('Show hint','clue')}${button('Guide me','guide')}</div>`)
}
function claimDigit(){
  recordSuccess(!state.retried)
  stopClock()
  digits.push(state.answer)
  celebrate()
  frame(`<h2>Digit found · ${state.answer}</h2>${codeStrip()}<p>${state.explanation}</p>
    <div class="actions">${primary(round===4?'Go to the door':'Next clue',round===4?'door':'next')}</div>`,false,'Clues',digits.length)
}
function door(){
  started=performance.now()-elapsed
  elapsed=null
  frame(`<h2>The final lock</h2><p>Enter your four digits from left to right.</p>${codeStrip()}
    <form id="lock"><input type="text" aria-label="Four-digit code" maxlength="4" inputmode="numeric" autocomplete="off">
    <button type="submit" class="primary">Unlock</button></form>`,false,'Clues',4)
  app.querySelector('#lock').onsubmit=e=>{
    e.preventDefault()
    const code=app.querySelector('input').value
    if(online&&!practice)moves.push('unlock:'+(/^\d{4}$/.test(code)?code:''))
    if(code!==digits.join(''))return tryAgain('Check the order of the four digits above.')
    recordSuccess(!state.retried)
    stopClock()
    celebrate()
    frame(`<h2>Door unlocked!</h2><p>You found all four clues and solved the code.</p><div class="actions">${primary('Finish','complete')}</div>`,false,'Clues',4)
  }
}

const engines={
  'pattern-detective':detective,'word-shuffle':wordShuffle,'picture-swap':pictureSwap,
  'number-rush':numberRush,'mystery-room':room,
  'find-the-connection':connection,'spot-the-difference':differences,'shopping-basket':basket,'memory-flip':flip,'whats-missing':missing,'memory-grid':pattern,'colour-confusion':colour}
function answer(i){
  if(state.options[i]!==state.answer){
    const message=game.id==='pattern-detective'?state.explanation:'Take a peek and try again.'
    tryAgain(message)
    return
  }
  if(game.id==='mystery-room')claimDigit()
  else solved()
}
const actions={
  watch,
  worksheet,finishSheet:()=>saveCompletion(week,5,app.querySelector('.sheet .save-result')),printSheet:()=>window.print(),
  retry:()=>retryAction?.(),
  setup:()=>options.setup(),
  signout:()=>request('Signing out…',()=>api('logout'),()=>{sessionStorage.removeItem('remind-pending');location.reload()}),
  letter:i=>{state.chosen.push(i);updateWord()},erase:()=>{state.chosen.pop();updateWord()},
  wordHint,wordCheck,piece,pictureHint,number,rushHint,door,complete:finish,
  guide:()=>{state.retried=true;claimDigit()},
  clue:()=>tryAgain(state.hint),
  spot,hint:()=>{
    const target=state.changes.find(i=>!state.found.has(i))
    state.hinted.add(target)
    feedback(state.details[target][3])
  },
  shop,grocery,verify:verifyBasket,review:()=>{state.retried=true;studyList()},
  week:n=>{week=n
    const url=new URL(window.location.href)
    url.searchParams.set('week',n)
    if(url.protocol.startsWith('http'))history.replaceState(null,'',url)
    home();app.querySelector('[aria-pressed=true]').focus({preventScroll:true})},
  jumpProgress:()=>{
    const panel=app.querySelector('.board')
    panel.focus({preventScroll:true})
    panel.scrollIntoView({block:'start'})
  },
  period:n=>{
    weekly=!!n
    for(const item of app.querySelectorAll('.period button'))
      item.setAttribute('aria-pressed',String(item.dataset.action==='period:'+n))
    leaderboard()
  },
  board:leaderboard,
  refresh:()=>location.reload(),open:intro,practice:intro,exit,start:()=>start(),restart:()=>start(true),
  flip:reveal,hide:()=>frame('<p>One object has been removed.</p><div class="actions">'+primary('Show remaining objects','show')+'</div>'),
  show:recall,answer,
  study:()=>{state.retried=true;state.selected.clear();drawGrid(true)},recall:()=>drawGrid(false),
  tile:i=>{
      const set=state.selected
    if(set.has(i))set.delete(i)
    else set.add(i)
    drawGrid(false,true)
    app.querySelector(`[data-action="tile:${i}"]`).focus({preventScroll:true})
    feedback(set.size+' selected')
  },
  check:()=>state.target.length===state.selected.size&&state.target.every(i=>state.selected.has(i))?solved():tryAgain('Try adjusting your squares, or look again.'),
  next:()=>round===total?finish():(started=performance.now()-elapsed,elapsed=null,round++,newRound())
}
if(!attempt)document.querySelector('#board-jump').onclick=()=>actions.jumpProgress()
app.onclick=e=>{
  const target=e.target.closest('button[data-action]')
  if(!target||target.disabled)return
  if(online&&!practice&&playing&&!['restart','exit'].includes(target.dataset.action))moves.push(target.dataset.action)
  const [name,i]=target.dataset.action.split(':')
  actions[name](Number(i))
}
if(attempt){
  game=games.find(g=>g.id===attempt.game)
  level=attempt.level
  seed=attempt.seed
  launch(false)
  for(const move of options.moves){
    if(verified!==null||typeof move!=='string')throw Error('Unexpected move')
    if(/^unlock:(?:[0-9]{4})?$/.test(move)){
      app.querySelector('#lock input').value=move.slice(7)
      app.querySelector('#lock').onsubmit({preventDefault(){}})
      continue
    }
    if(!/^[A-Za-z]+(?::[0-9]{1,3})?$/.test(move)||['exit','restart','refresh'].includes(move))throw Error('Invalid move')
    const target=app.querySelector(`button[data-action="${move}"]`)
    if(!target||target.disabled||target.hasAttribute('disabled'))throw Error('Unavailable move')
    app.onclick({target})
  }
  if(verified===null)throw Error('Unfinished')
  return verified
}
if(online&&options.pending){
  game=games.find(g=>g.id===options.pending.game)
  if(game){level=options.pending.level;return submit(options.pending)}
}
home()
}
if(typeof document!=='undefined'&&!document.documentElement.hasAttribute('data-online'))mount(document)
