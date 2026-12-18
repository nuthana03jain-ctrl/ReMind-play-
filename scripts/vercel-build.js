import {mkdir,copyFile,readFile,writeFile,cp} from 'node:fs/promises'

const source='remind/play/'
const out='dist/'+source
await mkdir(out,{recursive:true})
await copyFile('public/robots.txt','dist/robots.txt')
for(const name of ['access.js','app.js','catalogue.js','connected.js','admin.js','style.css','logo.svg','photos'])
  await cp(source+name,out+name,{recursive:true})
const page=(await readFile(source+'index.html','utf8'))
  .replace('<head>','<head><base href="/remind/play/">')
  .replace('<html ','<html data-online="true" ')
  .replace('src="app.js','src="connected.js')
  .replace('Demo mode · Progress is stored on this browser only.','ReMind · Private participant access')
await writeFile(out+'index.html',page)
