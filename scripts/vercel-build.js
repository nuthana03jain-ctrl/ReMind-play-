// Fail the build if the deployed API cannot start.
import '../api/remind.js'
import {mkdir,copyFile,readFile,writeFile,cp} from 'node:fs/promises'

const source='remind/play/'
const out='dist/'+source
await mkdir(out,{recursive:true})
await copyFile('public/robots.txt','dist/robots.txt')
for(const name of ['access.js','app.js','catalogue.js','connected.js','admin.js','style.css','logo.svg','photos','fonts'])
  await cp(source+name,out+name,{recursive:true})
const page=(await readFile(source+'index.html','utf8'))
  .replace('<head>','<head><base href="/remind/play/">')
  .replace('<html ','<html data-online="true" ')
  .replace('src="app.js','src="connected.js')
  .replace('Demo mode · Progress is stored on this browser only.','ReMind · Private participant access')
await writeFile(out+'index.html',page)

// Verify production credentials before replacing a working deployment.
// Never print request bodies, user data or environment values.
if(process.env.VERCEL_ENV==='production'){
  const {supabase}=await import('../server/database.js')
  const {normaliseReport}=await import('../server/rules.js')
  const db=supabase(process.env)
  let stage='programme database'
  try{
    const report=normaliseReport(await db.rpc('report',{}))
    if(report.cohorts.length!==1)throw Error()
    stage='activity schedule'
    await db.resources(report.cohorts[0].id)
    stage='organiser account'
    if(!await db.verifyOrganiser())throw Error()
    console.log('ReMind production database, schedule and organiser checks passed')
  }catch(err){
    throw Error('ReMind production check failed at '+stage+' (HTTP '+(err.upstreamStatus||'unavailable')+'). Check production settings.')
  }
}
