import {access,passwordEyes} from './access.js?v=mobile-1'
const view=document.querySelector('#view')
const status=document.querySelector('#status')
const el=id=>document.getElementById(id)
const date=(ms=Date.now())=>new Date(ms+19800000).toISOString().slice(0,10)
const fmt=t=>new Date(t).toLocaleString()
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
async function send(op,data={}){
  status.textContent='Working…'
  const response=await fetch('../api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result=await response.json()
  if(response.status===401&&op!=='login')location.replace('login')
  if(!response.ok)throw Error(result.error)
  status.textContent=''
  return result
}
function run(fn){
  return async e=>{
    e?.preventDefault()
    if(view.inert)return
    view.inert=true
    try{await fn(e)}
    catch(err){status.textContent=err.message;status.scrollIntoView()}
    finally{view.inert=false}
  }
}
function login(reset=false,name=''){
  status.textContent=''
  view.innerHTML=access(true,`<form class="panel login" method="post">
    <h1>${reset?'Set a password':'Organiser sign in'}</h1>
    <label>Username<input name="username" autocomplete="username" autocapitalize="none" required></label>
    ${reset?`<p>Organisers can ask the programme owner to change their password. Only the owner can use this recovery form.</p>
      <button type="button" id="request-code">Send owner code</button>
      <label>One-time code<input name="code" inputmode="numeric" autocomplete="one-time-code" required></label>`:''}
    <label>${reset?'New password (at least 10 characters)':'Password'}<input type="password" name="password" autocomplete="${reset?'new':'current'}-password" ${reset?'minlength="10"':''} required></label>
    ${reset?'<label>Confirm password<input type="password" name="confirm" autocomplete="new-password" required></label>':''}
    <button class="primary">${reset?'Reset password':'Sign in'}</button>
    <button type="button" id="forgot">${reset?'Back to sign in':'Forgot password?'}</button></form>`)
  passwordEyes(view)
  view.querySelector('.credentials').append(status)
  const form=view.querySelector('form')
  const username=form.elements.username
  username.value=name
  el('forgot').onclick=()=>login(!reset,username.value)
  if(reset)el('request-code').onclick=run(async()=>{
    if(!username.reportValidity()){status.textContent='Enter your username.';return}
    if(username.value.trim().replace(/ +/g,' ').toLowerCase()!=='nuthana')throw Error('Ask the programme owner to change your password.')
    await send('ownerRecovery',{username:username.value})
    status.textContent='Check your registered inbox for a recovery code or password reset link.'
  })
  form.onsubmit=run(async()=>{
    const details=Object.fromEntries(new FormData(form))
    if(reset){
      if(details.password!==details.confirm)throw Error('Passwords do not match.')
      delete details.confirm
      await send('resetOrganiser',details)
      login(false,username.value)
      status.textContent='Password saved. Sign in with your new password.'
      return
    }
    await send('login',details)
    location.replace('dashboard')
  })
}
function bindTeam(){
  const panel=el('team')
  if(!panel)return
  const output=el('staff-result')
  async function refresh(){
    const team=await admin('team')
    el('staff-list').innerHTML=team.filter(m=>m.active).map(m=>`<div class="row"><strong>${esc(m.name)}</strong><button data-edit="${esc(m.id)}" data-name="${esc(m.name)}">Change password</button><button data-disable="${esc(m.id)}">Remove access</button></div>`).join('')
  }
  panel.ontoggle=run(async()=>{
    output.replaceChildren()
    if(panel.open)await refresh()
  })
  const form=el('staff-add'),name=el('staff-name'),cancel=el('staff-cancel')
  passwordEyes(form)
  function edit(id='',username=''){
    form.reset()
    form.dataset.id=id
    name.value=username
    name.readOnly=!!id
    cancel.hidden=!id
    form.querySelector('.primary').textContent=id?'Save password':'Give access'
    output.textContent=''
  }
  cancel.onclick=()=>edit()
  form.onsubmit=run(async()=>{
    const username=name.value.trim().replace(/ +/g,' ').toLowerCase(),id=form.dataset.id
    const password=el('staff-password').value
    if(password!==el('staff-confirm').value){output.textContent='Passwords do not match.';return}
    if(!confirm(id?'Change the password for '+username+' and sign them out?':'Give '+username+' access to participant records and activity controls?'))return
    try{await admin('staffPassword',{username,password,id})}
    catch(err){status.textContent='';output.textContent=err.message;return}
    edit()
    output.textContent=username+(id?' can now sign in with the new password.':' now has organiser access. Share the password privately.')
    await refresh()
  })
  el('staff-list').onclick=run(async e=>{
    const {edit:id,name:username,disable}=e.target.dataset
    if(id){
      edit(id,username)
      requestAnimationFrame(()=>el('staff-password').focus())
    }
    if(disable&&confirm('Remove this organiser’s access? Their username will be retired.')){
      await admin('disableStaff',{id:disable})
      output.textContent='Access removed.'
      await refresh()
    }
  })
}
let data,cohort,assignments,members,attempts,filtered
const admin=(op,payload)=>send('admin/'+op,payload)
const select=(name,options)=>`<select id="${name}" aria-label="${name}">${options.map(([id,text])=>`<option value="${esc(id)}">${esc(text)}</option>`).join('')}</select>`
const weeks=[1,2,3,4,5,6]
function showStandings(){
  const selected=Number(el('progress-week').value)
  const scope=new Set(assignments.filter(a=>a.week===selected).map(a=>a.game))
  const rows=[]
  for(const m of members.filter(m=>m.active)){
    const best=new Map()
    for(const a of attempts){
      if(a.member!==m.id||a.status!=='completed'||(selected&&!scope.has(a.game)))continue
      const old=best.get(a.game)
      if(!old||a.points>old.points||(a.points===old.points&&a.ms<old.ms))best.set(a.game,a)
    }
    if(!best.size)continue
    const row={name:m.name,count:best.size,points:0,ms:0}
    for(const a of best.values()){row.points+=a.points;row.ms+=a.ms}
    rows.push(row)
  }
  const compare=(a,b)=>b.points-a.points||a.ms-b.ms
  rows.sort(compare)

  el('standings').innerHTML=rows.length?`<table aria-label="Leaderboard">
    <thead><tr><th>Player</th><th>Points</th><th>Games</th><th>Time (s)</th></tr></thead>
    <tbody>${rows.map(r=>{
      return `<tr><td>${esc(r.name)}</td><td>${r.points} / ${selected?'200':'1,200'}</td><td>${r.count}/${selected?2:12}</td><td>${(r.ms/1000).toFixed(2)}</td></tr>`
    }).join('')}</tbody></table>`:'<p>No games completed yet.</p>'
}
function dashboard(){
  cohort=data.cohorts[0]?.id
  view.innerHTML=`<div class="row"><h2>Organiser dashboard</h2><button id="logout">Sign out</button></div>
    ${data.owner?`<details class="box" id="team"><summary>Organiser access</summary>
      <p>Organisers can manage activities and participants, view results and export records.</p>
      <form id="staff-add"><label>Username<input autocomplete="off" id="staff-name" required pattern="[A-Za-z][A-Za-z0-9_ ]{2,29}" title="3–30 letters, spaces, digits or underscores, starting with a letter"></label><label>Password (at least 10 characters)<input id="staff-password" type="password" autocomplete="new-password" minlength="10" required></label>
      <label>Confirm password<input id="staff-confirm" type="password" autocomplete="new-password" minlength="10" required></label>
      <div class="row"><button type="submit" class="primary">Give access</button><button type="button" id="staff-cancel" hidden>Cancel</button></div></form>
      <p role="status" id="staff-result"></p><div id="staff-list"></div></details>`:''}
    ${cohort?`<section class="box"><div class="row"><h3>Leaderboard</h3>${select('progress-week',[[0,'All Time'],...weeks.map(w=>[w,'Week '+w])])}<button id="refresh">Refresh</button></div><div id="standings" class="scroll"></div></section>
    <details id="schedule-box" class="box"><summary>Manage activities · India time</summary>
      <p class="drive-state" data-connected="${data.driveStatus==='connected'}">Google Drive · ${data.driveStatus==='connected'?'Connected':data.driveStatus==='unavailable'?'Cannot read folder. Check access.':'Not connected'}</p>
      <label for="activity-picker">Activity</label><select id="activity-picker"></select><div id="video-check"></div><div id="schedule"></div><p id="schedule-result" role="status" aria-live="polite"></p></details>
    <details class="box reminders"><summary>WhatsApp reminders</summary>
      <label>Activity<select id="reminder-activity"></select></label>
      <label>Message<textarea rows="5" id="reminder-text" maxlength="1500"></textarea></label>
      <button type="button" class="primary" id="share-reminder">Share on WhatsApp ↗</button>
      <small>Choose a group and send in WhatsApp. No messages are sent automatically.</small>
    </details>
    <h3>Participants</h3>
    <p class="small">Players sign in on the <a href="../?access=participant" target="_blank" rel="noopener">participant page</a>.</p>
    <div id="metrics"></div><div class="filters"><input type="search" id="search" placeholder="Search names" aria-label="Search names">
    ${select('week',[['','All weeks'],...weeks.map(w=>[w,'Week '+w])])}
    ${select('game',[['','All games'],...assignmentsForGroup().map(a=>[a.game,a.title])])}
    ${select('completion',[['','All statuses'],['complete','Completed'],['pending','Pending'],['revoked','Revoked']])}
    <button id="csv">Export CSV</button></div>
    <div class="scroll" id="table"></div><div class="scroll" id="history"></div>`:`
    <section class="box"><form id="new">
    <label>Start date (India time)<input type="date" name="starts" required value="${date()}"></label>
    <button class="primary">Set start date</button></form></section>`}`
  bindTeam()
  el('logout').onclick=run(async()=>{await admin('logout');location.replace('login')})
  if(!cohort){
    el('new').onsubmit=run(async e=>{
      await admin('cohort',{name:'ReMind',starts:e.target.elements.starts.value})
      await load()
    })
    return
  }
  el('refresh').onclick=run(load)
  members=data.members.filter(m=>m.cohort===cohort)
  assignments=assignmentsForGroup()
  attempts=data.attempts.filter(t=>members.some(m=>m.id===t.member))
  el("progress-week").onchange=showStandings
  showStandings()
  const activities=[...assignments,...data.resources].sort((a,b)=>a.week-b.week||a.day-b.day)
  const choices=el('reminder-activity'),message=el('reminder-text')
  choices.innerHTML=activities.map((a,i)=>`<option value="${i}">Week ${a.week} · Day ${a.day} · ${esc(a.title)}</option>`).join('')
  choices.onchange=()=>{
    const a=activities[Number(choices.value)]
    const when=a.ready===false?'is coming soon':!a.enabled?'is currently locked':a.date>date()?'opens on '+a.date+' (India time)':'is open'
    message.value=`Hello everyone! 🌿
ReMind · Week ${a.week}
${a.title} ${when}.
`
  }
  choices.onchange()
  el('share-reminder').onclick=()=>{
    if(!message.value.trim())return message.focus()
    window.open('https://wa.me/?text='+encodeURIComponent(message.value.trim()),'_blank','noopener,noreferrer')
  }
  const picker=el('activity-picker')
  picker.innerHTML=weeks.map(w=>`<optgroup label="Week ${w}">${activities.filter(a=>a.week===w).map(a=>
    `<option value="${esc(a.game)}">Week ${w} · Day ${a.day} · ${esc(a.title)}</option>`).join('')}</optgroup>`).join('')
  function feedback(message,state){
    const result=el('schedule-result')
    result.dataset.state=state
    result.textContent=message
    if(message)result.scrollIntoView({block:'nearest'})
  }
  el('schedule').oninput=()=>feedback('Date changed. Tap Save date to apply it.','pending')
  picker.onchange=()=>{
    feedback('','')
    const i=activities.findIndex(item=>item.game===picker.value)
    const a=activities[i]
    const panel=el('video-check')
    panel.replaceChildren()
    if(a.resource&&a.day!==5){
      const n=a.day===1?1:2
      const connected=data.driveStatus==='connected'
      const message=data.driveStatus==='unavailable'?'Unable to check video':a.ready?
        (connected?'Video detected':'Existing video'):connected?'Waiting for video':'No video available'
      panel.innerHTML=`<div class="row"><strong>Video ${n} · ${message}</strong>
        ${a.ready?'<button type="button" aria-expanded="false">Preview video</button>':''}</div>
        ${connected&&!a.ready?`<small>Check Week ${a.week} / Video ${n}.mp4 and download permissions.</small>`:''}
        <div class="preview-player"></div>`
      const toggle=panel.querySelector('button')
      if(toggle)toggle.onclick=()=>{
        const player=panel.querySelector('.preview-player')
        const show=!player.childElementCount
        toggle.textContent=show?'Close preview':'Preview video'
        toggle.setAttribute('aria-expanded',String(show))
        player.replaceChildren()
        if(!show)return
        player.innerHTML='<video controls playsinline preload="metadata"></video><small role="status">Loading preview…</small>'
        const video=player.querySelector('video')
        const note=player.querySelector('small')
        video.setAttribute('aria-label','Preview of '+a.title)
        video.onloadedmetadata=()=>{note.textContent='Only you can see this preview. The release date stays the same.'}
        video.onerror=()=>{note.textContent='Preview unavailable. Check video access or sign in again.'}
        video.src='preview-'+a.week+'-'+n+'.mp4'
      }
    }
    const open=a.resource?a.open:a.enabled&&a.date&&a.date<=date()
    const upcoming=a.enabled&&a.date>date()
    const label=a.enabled&&a.ready===false?(upcoming?'Scheduled · awaiting video':'Awaiting video'):open?'Open':upcoming?'Scheduled':a.enabled?'Closed':'Locked'
    el('schedule').innerHTML=`<form data-index="${i}" data-id="${a.game}">
      <div><small>${label}</small></div>
      <input type="date" aria-label="Opening date for ${esc(a.title)}" name="release" value="${a.date||''}">
      <button value="save">Save date</button>
      <button class="primary" value="${open||upcoming||a.resource&&a.enabled?'lock':'unlock'}">${open||upcoming||a.resource&&a.enabled?'Lock':'Unlock now'}</button>
    </form>`
  }
  picker.onchange()
  el('schedule').onsubmit=run(async e=>{
    const f=e.target
    const a=activities[f.dataset.index]
    const action=e.submitter?.value||'save'
    const day=action==='unlock'?date():action==='lock'?a.date:f.elements.release.value
    if(action==='save'&&(!day||day<date()))return feedback('Choose today or a future date.','error')
    const enabled=action!=='lock'
    feedback(action==='save'?'Saving date…':enabled?'Unlocking…':'Locking…','pending')
    try{
      await admin(a.resource?'resource':'assign',{cohort,game:a.game,release:day?day+'T00:00:00+05:30':null,enabled})
      const fresh=await admin('report')
      const saved=(a.resource?fresh.resources:fresh.assignments).find(item=>item.game===a.game&&(a.resource||item.cohort===cohort))
      if(!saved||saved.enabled!==enabled||(enabled&&saved.date!==day))throw Error('Unconfirmed')
      data=fresh
      dashboard()
      const current=el('activity-picker')
      current.value=a.game
      current.onchange()
      el('schedule-box').open=true
      const kind=!a.resource?'Game':a.day===5?'Worksheet':'Video'
      const when=day&&new Date(day+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
      const confirmation=action==='lock'?' locked.':action==='unlock'?' unlocked.':' date saved for '+when+'.'
      const detail=!enabled?'':saved.ready===false?' Waiting for the video upload.':day>date()?' Opens at midnight IST.':' Open now.'
      feedback('✓ '+kind+confirmation+detail,'success')
    }catch{
      status.textContent=''
      feedback('Couldn’t confirm the change. Refresh to check the saved schedule.','error')
    }
  })
  for(const id of ['search','week','game','completion'])el(id).oninput=render
  el('csv').onclick=download
  render()
}
const assignmentsForGroup=()=>data.assignments.filter(a=>a.cohort===cohort)
const completed=(m,a)=>attempts.some(t=>t.member===m.id&&t.game===a.game&&t.status==='completed')
const eligible=()=>assignments.filter(a=>a.eligible||members.some(m=>completed(m,a)))
const percent=(n,d)=>d?Math.round(100*n/d)+'%':'—'
function render(){
  const active=members.filter(m=>m.active)
  const count=list=>active.reduce((n,m)=>n+list.filter(a=>completed(m,a)).length,0)
  const due=eligible()
  const total=active.length*due.length
  const done=count(due)
  const stats=[['Registered',members.length],['Access enabled',active.length],['Played',active.filter(m=>attempts.some(t=>t.member===m.id)).length],
    ['Assigned',active.length*assignments.filter(a=>a.enabled).length],['Released',total],['Completed',done],['Pending',total-done],['Participation',percent(done,total)]]
  el('metrics').innerHTML=stats.map(([label,value])=>`<div>${label}<strong>${value}</strong></div>`).join('')
  const scope=due.filter(a=>(!el('week').value||a.week===+el('week').value)&&(!el('game').value||el('game').value===a.game))
  const filter=el('completion').value
  filtered=members.filter(m=>m.name.toLowerCase().includes(el('search').value.toLowerCase())&&(!filter||
    (filter==='revoked'?!m.active:m.active&&scope.some(a=>completed(m,a)===(filter==='complete')))))
  const cell=(m,w)=>{
    const list=scope.filter(a=>a.week===w)
    return list.length?list.filter(a=>completed(m,a)).length+'/'+list.length:'—'
  }
  el('table').innerHTML=`<table><thead><tr><th>Participant</th>${weeks.map(w=>`<th>Week ${w}</th>`).join('')}<th>Overall</th><th>Access</th></tr></thead>
  <tbody>${filtered.map((m,i)=>`<tr><td><button data-history="${i}">${esc(m.name)}</button></td>${weeks.map(w=>`<td>${cell(m,w)}</td>`).join('')}
  <td>${percent(due.filter(a=>completed(m,a)).length,due.length)}</td>
  <td>${!m.active?'Revoked':m.joined?'Joined':'Pending'} ${m.active?`<button data-reset="${i}">Reset password</button> <button data-revoke="${i}">Revoke</button>`:''}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th>Overall</th>${weeks.map(w=>{const list=scope.filter(a=>a.week===w);return '<td>'+percent(count(list),active.length*list.length)+'</td>'}).join('')}<td>${percent(done,total)}</td><td></td></tr></tfoot></table>`
  el('history').replaceChildren()
  el('table').onclick=run(async e=>{
    const d=e.target.dataset
    if(d.history!==undefined){
      const m=filtered[d.history]
      el('history').innerHTML=`<h3>${esc(m.name)} · Attempts</h3><table><thead><tr><th>Game</th><th>Started</th><th>Status</th><th>Finished</th><th>Points</th></tr></thead><tbody>${attempts.filter(t=>t.member===m.id).map(t=>`<tr><td>${esc(t.game)}</td><td>${fmt(t.started)}</td><td>${t.status}</td><td>${t.finished?fmt(t.finished):'—'}</td><td>${t.points??'—'}</td></tr>`).join('')}</tbody></table>`
      el('history').scrollIntoView()
    }else if(d.reset!==undefined){
      const m=filtered[d.reset]
      if(!confirm('Have you verified '+m.name+'’s identity? Creating a code will sign them out and replace any previous code.'))return
      const {code}=await admin('resetCode',{member:m.id})
      const box=el('history')
      box.innerHTML=`<h3>Reset password · ${esc(m.name)}</h3><p>Share privately with this participant only. Valid once for 15 minutes.</p><input aria-label="Reset code" readonly><button id="copy-code">Copy code</button><button id="hide-code">Close</button>`
      const field=box.querySelector('input')
      field.value=code.match(/.{1,4}/g).join(' ')
      el('copy-code').onclick=async e=>{
        const button=e.currentTarget
        try{await navigator.clipboard.writeText(code);button.textContent='Copied'}
        catch{field.select();button.textContent='Select and copy manually'}
      }
      el('hide-code').onclick=()=>box.replaceChildren()
      setTimeout(()=>{if(field.isConnected)box.replaceChildren()},900000)
      box.scrollIntoView({block:'center'})
    }else if(d.revoke!==undefined&&confirm('Sign this member out and disable their access?')){
      await admin('revoke',{member:filtered[d.revoke].id})
      await load()
    }
  })
}
function download(){
  const rows=[['Name','Week','Game','Attempts','Completion','Last completion UTC','Points out of 100']]
  for(const m of filtered)for(const a of eligible()){
    if(el('week').value&&+el('week').value!==a.week||el('game').value&&el('game').value!==a.game)continue
    const runs=attempts.filter(t=>t.member===m.id&&t.game===a.game)
    const saved=runs.filter(t=>t.finished)
    if(el('completion').value==='complete'&&!saved.length||el('completion').value==='pending'&&saved.length)continue
    rows.push([m.name,a.week,a.title,runs.length,saved.length?'Completed':'Pending',saved.map(t=>t.finished).sort().at(-1)||'',saved.length?Math.max(...saved.map(t=>t.points)):''])
  }
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'}))
  a.download='participation.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function load(){data=await admin('report');dashboard()}
function recovery(){
  const hash=new URLSearchParams(location.hash.slice(1))
  history.replaceState(null,'',location.pathname)
  const access=hash.get('access_token')
  if(!access||hash.get('type')!=='recovery'){
    login()
    status.textContent='This link is invalid or expired. Select Forgot password to try again.'
    return
  }
  view.innerHTML=`<form class="panel login"><h1>Reset password</h1>
    <label>New password (10–72 characters)<input type="password" autocomplete="new-password" minlength="10" maxlength="72" required></label>
    <label>Repeat password<input type="password" autocomplete="new-password" required></label>
    <button class="primary">Save password</button></form>`
  passwordEyes(view)
  view.querySelector('form').onsubmit=run(async e=>{
    const [first,second]=e.target.querySelectorAll('input')
    if(first.value!==second.value)throw Error('Passwords do not match.')
    try{await send('reset',{access,password:first.value})}
    catch{throw Error('Could not reset. Try a different password or request a fresh link from the sign-in page.')}
    login()
    status.textContent='Password saved. Sign in with your new password.'
  })
}
if(location.pathname.endsWith('/login')&&location.hash)recovery()
else if(location.pathname.endsWith('/login'))login()
else run(load)()
