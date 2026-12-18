import {games,score100} from '../remind/play/catalogue.js'

// The final legacy test score was saved before this rollout boundary.
const cutover=Date.parse('2026-12-18T11:04:00Z')
export function normaliseReport(report){
  for(const a of report.attempts){
    if(a.status==='completed'&&Date.parse(a.finished)<cutover)
      a.points=score100(a.game,a.level,a.points)
  }
  // The original weekly defaults were UTC midnight. Only organiser-selected
  // dates are stored at India midnight, so default slots stay unavailable.
  for(const a of report.assignments){
    const index=games.findIndex(g=>g.id===a.game)
    if(index>=0)a.day=index%2===0?2:4
    a.date=playDate(a.release_at)
    if(!a.date){
      a.enabled=false
      a.eligible=false
    }
  }
  return report
}
export const dayIST=ms=>new Date(ms+19800000).toISOString().slice(0,10)
export function playDate(value){
  const ms=Date.parse(value)
  return Number.isFinite(ms)&&(ms+19800000)%86400000===0?dayIST(ms):null
}
export function schedule(profile,report,now=Date.now()){
  const matches=report.members.filter(m=>m.active&&m.name===profile.name)
  // Older installations only return the display name. Never infer across duplicate names.
  if(matches.length!==1)throw Error('Ambiguous participant')
  const cohort=matches[0].cohort
  const today=dayIST(now)
  const slots=report.assignments.filter(a=>a.cohort===cohort&&a.enabled&&a.date)
  const dates=Object.fromEntries(slots.map(a=>[a.game,a.date]))
  const open=slots.filter(a=>dates[a.game]<=today&&profile.available.includes(a.game))
  return {...profile,dates,today,available:open.map(a=>a.game),week:open.find(a=>profile.records?.[a.game]!=='Completed')?.week??open[0]?.week??slots.filter(a=>a.date>today).sort((a,b)=>a.date.localeCompare(b.date))[0]?.week??profile.week}
}
export function standings(board,report){
  // Keep the RPC's visibility filter. Historical rows need their original difficulty.
  if(report.cohorts.length!==1)return board
  const players=new Map(report.members.map(m=>[m.id,m.name]))
  const allowed=new Set(board.map(r=>r.player))
  const best=new Map()
  for(const a of report.attempts){
    const player=players.get(a.member)
    if(a.status!=='completed'||!allowed.has(player))continue
    const key=a.member+':'+a.game
    const old=best.get(key)
    if(!old||a.points>old.points||a.points===old.points&&a.ms<old.ms)
      best.set(key,{player,id:a.game,points:a.points,ms:a.ms})
  }
  return [...best.values()]
}
