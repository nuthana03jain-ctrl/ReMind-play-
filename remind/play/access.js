export function access(organiser,form){
  const base=organiser?'../':'./'
  return `<div class="access">
    <section class="credentials">
      <img src="${base}logo.svg?v=wordmark-4" alt="ReMind" width="186">
      <div class="roles" role="navigation" aria-label="Choose your role">
        <a href="${base}?access=participant" ${organiser?'':'aria-current="page"'}>Participant</a>
        <a href="${base}admin/" ${organiser?'aria-current="page"':''}>Organiser</a>
      </div>
      ${form}
    </section>
  </div>`
}

export function passwordEyes(root){
  const fields=[...root.querySelectorAll('input:not([readonly]):not([type=checkbox])')].filter(field=>field.closest('.credentials')&&field.form?.querySelector('button.primary'))
  for(const [i,field] of fields.entries()){
    if(!field.inputMode)field.inputMode='text'
    field.enterKeyHint=fields[i+1]?'next':'go'
    field.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.isComposing&&fields[i+1]){
        event.preventDefault()
        fields[i+1].focus()
      }
    })
    field.addEventListener('focus',()=>{
      // The visual viewport can shrink independently of the page on mobile.
      const viewport=window.visualViewport
      const adjust=()=>{
        if(document.activeElement!==field||!matchMedia('(pointer:coarse)').matches)return
        const top=viewport?.offsetTop||0
        const bottom=top+(viewport?.height||innerHeight)
        const input=field.getBoundingClientRect()
        const submit=field.form.querySelector('button.primary').getBoundingClientRect()
        const end=submit.bottom-input.top+40<=bottom-top?submit.bottom:input.bottom
        if(end>bottom-12)window.scrollBy(0,end-bottom+12)
        else if(input.top<top+12)window.scrollBy(0,input.top-top-12)
      }
      viewport?.addEventListener('resize',adjust)
      requestAnimationFrame(adjust)
      field.addEventListener('blur',()=>viewport?.removeEventListener('resize',adjust),{once:true})
    })
  }
  fields[0]?.form.addEventListener('submit',()=>{
    if(fields.includes(document.activeElement))document.activeElement.blur()
  })
  for(const input of root.querySelectorAll('input[type=password]')){
    const wrapper=document.createElement('span')
    wrapper.className='password-wrap'
    input.replaceWith(wrapper)
    const toggle=document.createElement('button')
    toggle.type='button'
    toggle.className='eye'
    toggle.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3L21 21"/></svg>'
    function reveal(on){
      input.type=on?'text':'password'
      toggle.title=on?'Hide password':'Show password'
      toggle.setAttribute('aria-label',toggle.title)
      toggle.setAttribute('aria-pressed',String(on))
    }
    reveal(false)
    toggle.onclick=()=>reveal(input.type==='password')
    wrapper.append(input,toggle)
    input.form.addEventListener('reset',()=>reveal(false))
  }
}
