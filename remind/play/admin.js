import {access,passwordEyes} from './access.js?v=portrait-2'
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
let data,cohort,assignments,members,attempts,filtered,gamesDone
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
    <section class="box tracker">
      <div class="row"><h3>Participant progress</h3><small>5 activities per week</small></div>
      <div class="tracking-controls">
        ${select('week',weeks.map(w=>[w,'Week '+w]))}
        ${select('completion',[['','All participants'],['idle','Not started'],['partial','In progress'],['complete','Completed'],['revoked','Revoked']])}
        <input type="search" id="search" placeholder="Search by name" aria-label="Search by name">
      </div>
      <div id="table"></div><small id="tracking-count"></small>
      <p class="small">Earlier videos and paper worksheets may be missing. Tracking starts with this update.</p>
      <details><summary>Game statistics and export</summary><div id="metrics"></div>
        <div class="filters">${select('game',[['','All games'],...assignmentsForGroup().map(a=>[a.game,a.title])])}
        <button id="csv">Export CSV</button><a href="../?access=participant" target="_blank" rel="noopener">Participant page</a></div></details>
    </section>`:`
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
  const memberIds=new Set(members.map(m=>m.id))
  attempts=data.attempts.filter(t=>memberIds.has(t.member))
  gamesDone=new Set(attempts.filter(t=>t.status==='completed').map(t=>t.member+':'+t.game))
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
      const message=a.link?'Drive link saved':data.driveStatus==='unavailable'?'Unable to check video':a.ready?
        (connected?'Video detected':'Existing video'):connected?'Waiting for video':'No video available'
      panel.innerHTML=`<div class="row"><strong>Video ${n} · ${message}</strong>
        ${a.ready?'<button type="button" aria-expanded="false">Preview video</button>':''}</div>
        ${connected&&!a.ready?`<small>${esc(a.driveIssue||'Check the video in the connected folder.')}</small>`:''}
        <div class="preview-player"></div>
        <label>Video title<input id="lesson-title" maxlength="120" value="${esc(a.title)}"></label>
        <label>Video description (optional)<textarea id="lesson-description" rows="3" maxlength="300" placeholder="Describe the video in one or two sentences.">${esc(a.description??'')}</textarea></label>
        <small>Up to 300 characters. Participants see this below the title on the weekly page and above the player.</small>
        <button type="button" id="save-title">Save title and description</button>
        ${data.driveStatus==='unconfigured'?`<label>Google Drive file link<input id="lesson-link" type="url" placeholder="https://drive.google.com/file/d/…" value="${esc(a.link||'')}"></label>
        <small>Give participants Viewer access in Drive. Anyone with the link can share it if you enable public link sharing.</small>
        ${a.link?'<small>Clear the link and save to restore the previous video source.</small>':''}`:''}`
      el('save-title').onclick=run(async()=>{
        const title=el('lesson-title').value.trim()
        if(!title)return feedback('Enter a video title.','error')
        const description=el('lesson-description').value.trim()
        await admin('videoTitle',{cohort,game:a.game,title,description})
        a.description=description
        el('lesson-description').value=description
        a.title=title
        el('lesson-title').value=title
        const label='Week '+a.week+' · Day '+a.day+' · '+title
        picker.options[picker.selectedIndex].textContent=label
        choices.options[i].textContent=label
        feedback('Title and description saved. The release date and lock are unchanged.','success')
      })
      const toggle=panel.querySelector('button[aria-expanded]')
      if(toggle)toggle.onclick=()=>{
        const player=panel.querySelector('.preview-player')
        const show=!player.childElementCount
        toggle.textContent=show?'Close preview':'Preview video'
        toggle.setAttribute('aria-expanded',String(show))
        player.replaceChildren()
        if(!show)return
        if(a.link){
          const frame=document.createElement('iframe')
          frame.src=a.link
          frame.title=a.title
          frame.allowFullscreen=true
          player.append(frame)
          return
        }
        player.innerHTML='<video controls controlslist="nodownload" playsinline preload="metadata"></video><small role="status">Loading preview…</small>'
        const video=player.querySelector('video')
        video.oncontextmenu=event=>event.preventDefault()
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
      <button value="save">${a.resource&&a.day!==5&&data.driveStatus==="unconfigured"?"Save video and date":"Save date"}</button>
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
    const extra={}
    if(a.resource&&a.day!==5&&el('lesson-link')){
      extra.link=el('lesson-link').value.trim()
      extra.title=el('lesson-title').value.trim()
      extra.description=el('lesson-description').value.trim()
      if(extra.link&&(!extra.title||!extra.link.startsWith('https://drive.google.com/')))
        return feedback('Enter a title and a Google Drive file link.','error')
    }
    const enabled=action!=='lock'
    feedback(action==='save'?'Saving date…':enabled?'Unlocking…':'Locking…','pending')
    try{
      await admin(a.resource?'resource':'assign',{...extra,cohort,game:a.game,release:day?day+'T00:00:00+05:30':null,enabled})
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
      feedback(extra.link?'Couldn’t confirm the save. Check the Drive file link and refresh to verify.':'Couldn’t confirm the change. Refresh to check the saved schedule.','error')
    }
  })
  for(const id of ['search','week','completion'])el(id).oninput=render
  el('csv').onclick=download
  render()
}
const assignmentsForGroup=()=>data.assignments.filter(a=>a.cohort===cohort)
const completed=(m,a)=>gamesDone.has(m.id+':'+a.game)
const eligible=()=>assignments.filter(a=>a.eligible||members.some(m=>completed(m,a)))
const percent=(n,d)=>d?Math.round(100*n/d)+'%':'—'
function render(){
  const active=members.filter(m=>m.active)
  const count=list=>active.reduce((n,m)=>n+list.filter(a=>completed(m,a)).length,0)
  const due=eligible()
  const total=active.length*due.length
  const done=count(due)
  const played=new Set(attempts.map(t=>t.member))
  const stats=[['Registered',members.length],['Access enabled',active.length],['Played',active.filter(m=>played.has(m.id)).length],
    ['Assigned',active.length*assignments.filter(a=>a.enabled).length],['Released',total],['Completed',done],['Pending',total-done],['Participation',percent(done,total)]]
  el('metrics').innerHTML=stats.map(([label,value])=>`<div>${label}<strong>${value}</strong></div>`).join('')
  const w=Number(el('week').value),filter=el('completion').value
  const markers=new Set(data.done||[])
  const weekGames=assignments.filter(a=>a.week===w)
  const progress=m=>{
    const has=day=>Number(markers.has(m.id+'-'+w+'-'+day))
    const v=has(1)+has(3),g=weekGames.filter(a=>gamesDone.has(m.id+':'+a.game)).length,s=has(5)
    return {v,g,s,n:v+g+s}
  }
  const query=el('search').value.trim().toLowerCase()
  filtered=members.filter(m=>{
    const {n}=progress(m)
    return m.name.toLowerCase().includes(query)&&(!filter||(filter==='revoked'?!m.active:
      m.active&&data.done!=null&&filter===(n===0?'idle':n===5?'complete':'partial')))
  })
  const missing=data.done==null
  el('table').innerHTML=(missing?'<p role="alert">Video and worksheet progress unavailable. Refresh to retry.</p>':'')+
    '<div class="track-grid track-head"><span>Participant</span><span>Videos</span><span>Games</span><span>Worksheet</span><span>Weekly progress</span></div>'+
    (filtered.map((m,i)=>{
      const {v,g,s,n}=progress(m)
      const initials=m.name.split(' ').slice(0,2).map(part=>part[0]).join('').toUpperCase()
      return `<button type="button" class="track-grid" data-history="${i}" aria-expanded="false">
        <span class="track-name"><span class="initials" aria-hidden="true">${esc(initials)}</span><span>${esc(m.name)}${m.active?'':' · Revoked'}</span></span>
        <span class="metric">Videos <b>${missing?'—':v+'/2'}</b></span>
        <span class="metric">Games <b>${g}/2</b></span>
        <span class="metric">Worksheet <b>${missing?'—':s+'/1'}</b></span>
        <span class="track-bar"><progress max="5" value="${missing?0:n}" aria-label="Weekly progress"></progress><b>${missing?'—':n*20+'%'}</b></span>
        <span class="arrow" aria-hidden="true">›</span></button>`
    }).join('')||'<p>No matching participants</p>')+'<div id="history" hidden></div>'
  el('tracking-count').textContent=filtered.length+' of '+members.length+' participants'
  el('table').onclick=run(async e=>{
    const target=e.target.closest('button')
    if(!target)return
    const d=target.dataset
    if(d.history!==undefined){
      const m=filtered[d.history],box=el('history')
      const close=target.getAttribute('aria-expanded')==='true'
      el('table').querySelectorAll('[data-history]').forEach(btn=>btn.setAttribute('aria-expanded','false'))
      box.replaceChildren()
      box.hidden=close
      if(close)return
      target.setAttribute('aria-expanded','true')
      target.after(box)
      const runs=attempts.filter(t=>t.member===m.id)
      box.innerHTML=`<strong>${esc(m.name)} · ${!m.active?'Revoked':m.joined?'Joined':'Pending'}</strong>
        <p>Week ${w} · ${data.resources.filter(a=>a.week===w&&markers.has(m.id+'-'+w+'-'+a.day)).map(a=>esc(a.title)+' completed').join(' · ')||'No video or worksheet completions recorded'}</p>
        <strong>Game history · All weeks</strong>
        ${runs.map(t=>`<p>${esc(assignments.find(a=>a.game===t.game)?.title||t.game)} · ${esc(t.status)} · ${t.points??'—'} points<br>Started ${fmt(t.started)}${t.finished?' · Finished '+fmt(t.finished):''}</p>`).join('')||'<p>No games played</p>'}
        ${m.active?`<div class="row"><button data-reset="${d.history}">Reset password</button><button data-revoke="${d.history}">Revoke</button></div>`:''}`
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
    if(el('game').value&&el('game').value!==a.game)continue
    const runs=attempts.filter(t=>t.member===m.id&&t.game===a.game)
    const saved=runs.filter(t=>t.finished)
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
