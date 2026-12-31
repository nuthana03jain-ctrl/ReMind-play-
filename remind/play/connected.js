import {access,passwordEyes} from './access.js?v=wordmark-4'
import {mount} from './app.js?v=benefits-1'
const main=document.querySelector('main')
async function api(op,body={}){
  let response
  try{
    response=await fetch('./api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:globalThis.AbortSignal?.timeout?.(25000)})
  }catch{throw Object.assign(Error('Check your connection and retry.'),{status:0})}
  const data=await response.json().catch(()=>null)
  if(!data)throw Object.assign(Error('ReMind returned an unexpected response. Please retry.'),{status:response.status||502})
  if(!response.ok)throw Object.assign(Error(data.error),{record:data.record,closed:data.closed,status:response.status})
  return data
}
let invite=new URLSearchParams(location.hash.slice(1)).get('invite')
if(invite)history.replaceState(null,'',location.pathname)
async function begin(){
  main.textContent='Opening your activities…'
  try{
    if(invite){
      await api('claim',{invite})
      invite=null
      sessionStorage.removeItem('remind-pending')
    }
    const profile=await api('me').catch(async error=>{
      if(error.status!==0&&!(error.status>=500))throw error
      await new Promise(resolve=>setTimeout(resolve,800))
      return api('me')
    })
    let pending
    try{pending=JSON.parse(sessionStorage.getItem('remind-pending'))}catch{}
    mount(document,{api,profile,pending,setup:()=>playerForm('setPassword',profile.name)})
  }catch(error){
    if([401,403].includes(error.status))return playerForm()
    if(error.status===undefined)console.error('Activity startup failed',error)
    const message=error.status===undefined?'ReMind could not display your activities. Reload the page to try again.':
      error.status===429?'Too many requests. Please wait a minute before retrying.':
      error.status>=500?'ReMind is temporarily unavailable. Please try again shortly.':error.message
    promptUser(message,'Retry')
    if(error.status===undefined)main.querySelector('button').onclick=()=>location.reload()
    if(!invite){
      const login=document.createElement('button')
      login.textContent='Back to sign in'
      login.onclick=()=>playerForm()
      main.querySelector('.actions').append(login)
    }
  }
}
function promptUser(message,label){
  main.innerHTML='<section class="panel"><h1>ReMind</h1><p></p><div class="actions"><button class="primary"></button></div></section>'
  main.querySelector('p').textContent=message
  const button=main.querySelector('button')
  button.textContent=label
  button.onclick=begin
}
if(invite)promptUser('This link works once. Other players will see your display name, score and time on the leaderboard.','Accept invitation')
else begin()

function playerForm(mode='playerLogin',name=''){
  const reset=mode==='resetPlayer'
  const setup=mode==='setPassword'
  const signIn=mode==='playerLogin'
  const title=reset?'Reset password':setup?'Set your password':signIn?'Participant sign in':'Create your account'
  document.querySelector('#help').onclick=()=>alert('Use your display name and password each time you play. New players can create an account here.')
  document.querySelector('#brand').onclick=null
  document.title=title+' · ReMind'
  main.innerHTML=access(false,`<form method="post" class="panel player-access">
    <div><h1>${title}</h1><p>${reset?'Ask your organiser privately for a one-time code. It expires in 15 minutes.':setup?'Use this password when you return.':signIn?'Continue your weekly videos, games and worksheets.':'Choose a display name for the leaderboard.'}</p></div>
    <label>Display name<input name="name" autocomplete="username" maxlength="30" required ${setup?'readonly':''}></label>
    ${reset?'<label>Reset code<input name="code" inputmode="numeric" placeholder="12 digits" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" required></label>':''}
    <label>${reset?'New password':'Password'}<input name="password" type="password" autocomplete="${signIn?'current':'new'}-password" minlength="8" required></label>
    ${reset?'<label>Confirm new password<input name="confirm" type="password" autocomplete="new-password" required></label><p>Use at least 8 characters.</p>':signIn?'':'<p class="small">Use at least 8 characters. Other players see your display name, score and time.</p>'}
    <p role="alert"></p>
    <button class="primary">${reset?'Reset password':setup?'Save password':signIn?'Sign in':'Create account'}</button>
    ${signIn?'<button class="forgot" type="button">Forgot password?</button>':''}
    <button class="switch-mode" type="button">${reset?'Back to sign in':setup?'Back to activities':signIn?'New to ReMind? Create account':'Already registered? Sign in'}</button>
  </form>`)
  const form=main.querySelector('form')
  form.elements.name.value=name
  if(signIn)form.querySelector('.forgot').onclick=()=>playerForm('resetPlayer',form.elements.name.value)
  form.querySelector('.switch-mode').onclick=()=>setup?location.reload():playerForm(signIn?'register':'playerLogin',form.elements.name.value)
  passwordEyes(form)
  form.onsubmit=async e=>{
    e.preventDefault()
    if(form.inert)return
    const values=Object.fromEntries(new FormData(form))
    if(reset&&values.password!==values.confirm){
      form.querySelector('[role=alert]').textContent='Passwords do not match.'
      return
    }
    delete values.confirm
    form.inert=true
    form.querySelector('[role=alert]').textContent='Please wait…'
    try{
      await api(mode,values)
      if(!setup)sessionStorage.removeItem('remind-pending')
      if(reset){
        playerForm('playerLogin',values.name)
        main.querySelector('[role=alert]').textContent='Password reset. Sign in with your new password.'
        return
      }
      location.reload()
    }catch(err){
      form.inert=false
      form.querySelector('[role=alert]').textContent=err.message
    }
  }
}
