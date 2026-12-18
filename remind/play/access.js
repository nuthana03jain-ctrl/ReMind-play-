export function access(organiser,form){
  const base=organiser?'../':'./'
  return `<div class="access">
    <div class="landscape" aria-hidden="true"></div>
    <section class="credentials">
      <img src="${base}logo.svg" alt="ReMind" width="186">
      <div class="roles" role="navigation" aria-label="Choose your role">
        <a href="${base}?access=participant" ${organiser?'':'aria-current="page"'}>Participant</a>
        <a href="${base}admin/" ${organiser?'aria-current="page"':''}>Organiser</a>
      </div>
      ${form}
    </section>
  </div>`
}
